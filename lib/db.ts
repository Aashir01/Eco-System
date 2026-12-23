import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * One small query layer over two drivers. With DATABASE_URL set it talks to Postgres;
 * without it, it runs Postgres in-process (PGlite) from .data/, creates the tables and
 * loads the demo listings, so a fresh clone works with no setup.
 */
type Row = Record<string, unknown>;
export type Query = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;

export type Db = {
  query: Query;
  tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
  exec: (sql: string) => Promise<void>;
  close: () => Promise<void>;
};

export async function openPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } = await import("@electric-sql/pglite/contrib/btree_gist");
  const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");
  if (dataDir) await mkdir(/*turbopackIgnore: true*/ path.dirname(dataDir), { recursive: true });
  const pg = new PGlite({ dataDir, extensions: { btree_gist, pg_trgm } });
  await pg.waitReady;
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
    tx: (fn) =>
      pg.transaction((t) =>
        fn(async <T>(text: string, params: unknown[] = []) => (await t.query<T>(text, params)).rows),
      ) as never,
    exec: async (sql) => void (await pg.exec(sql)),
    close: () => pg.close(),
  };
}

export async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: url, max: Number(process.env.DATABASE_POOL ?? 10) });
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await pool.query(text, params)).rows as T[],
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(async <T>(text: string, params: unknown[] = []) =>
          (await client.query(text, params)).rows as T[],
        );
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
    exec: async (sql) => void (await pool.query(sql)),
    close: () => pool.end(),
  };
}

export async function migrate(db: Db, dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "db")) {
  await db.exec("create table if not exists migrations (name text primary key, at timestamptz not null default now())");
  const done = new Set((await db.query<{ name: string }>("select name from migrations")).map((r) => r.name));
  const files = (await readdir(/*turbopackIgnore: true*/ dir)).filter((f) => f.endsWith(".sql")).sort();
  const ran: string[] = [];
  for (const name of files) {
    if (done.has(name)) continue;
    const sql = await readFile(/*turbopackIgnore: true*/ path.join(dir, name), "utf8");
    await db.exec(`begin;\n${sql}\n;insert into migrations (name) values ('${name.replaceAll("'", "''")}');\ncommit;`);
    ran.push(name);
  }
  return ran;
}

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) return openPostgres(process.env.DATABASE_URL);
  if (process.env.NODE_ENV === "production" && process.env.KILTER_DEMO !== "1") {
    throw new Error("Set DATABASE_URL, or KILTER_DEMO=1 to run on the embedded demo database.");
  }
  const db = await openPglite(path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.KILTER_DATA ?? ".data/kilter"));
  await migrate(db);
  const { seed } = await import("./seed");
  await seed(db);
  return db;
}

// Survives hot reloads, which would otherwise open the same data directory twice.
const store = globalThis as unknown as { __kilterDb?: Promise<Db> };

export function db(): Promise<Db> {
  store.__kilterDb ??= open().catch((e) => {
    store.__kilterDb = undefined;
    throw e;
  });
  return store.__kilterDb;
}

export const q: Query = async (text, params) => (await db()).query(text, params);

export async function one<T>(text: string, params?: unknown[]): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}

export const isOverlap = (e: unknown) => (e as { code?: string })?.code === "23P01";
export const isDuplicate = (e: unknown) => (e as { code?: string })?.code === "23505";
