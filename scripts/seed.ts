import { migrate, openPostgres } from "../lib/db";
import { seed } from "../lib/seed";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Without it the app loads the demo listings by itself.");
const db = await openPostgres(url);
await migrate(db);
console.log((await seed(db)) ? "Loaded the demo listings" : "Skipped: this database already has users");
await db.close();
