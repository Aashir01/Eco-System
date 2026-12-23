import { openPostgres } from "../lib/db";

const [email] = process.argv.slice(2);
if (!process.env.DATABASE_URL || !email) throw new Error("Usage: DATABASE_URL=... npm run make-admin -- someone@example.com");
const db = await openPostgres(process.env.DATABASE_URL);
const rows = await db.query("update users set role = 'admin' where lower(email) = lower($1) returning id", [email]);
console.log(rows.length ? `${email} is now an admin` : `No account uses ${email}. Join first, then run this again.`);
await db.close();
