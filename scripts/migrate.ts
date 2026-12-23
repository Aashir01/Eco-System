import { migrate, openPostgres } from "../lib/db";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Without it the app migrates its embedded database by itself.");
const db = await openPostgres(url);
const ran = await migrate(db);
console.log(ran.length ? `Applied ${ran.join(", ")}` : "Already up to date");
await db.close();
