import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

const N = 2 ** 15;
const scrypt = (pw: string, salt: Buffer, opts: ScryptOptions) =>
  new Promise<Buffer>((ok, no) =>
    scryptCb(pw.normalize("NFKC"), salt, 32, { ...opts, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))),
  );

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${N}$${salt.toString("base64")}$${(await scrypt(pw, salt, { N })).toString("base64")}`;
}

export async function checkPassword(pw: string, stored: string) {
  const [, n, salt, key] = stored.split("$");
  const want = Buffer.from(key, "base64");
  return timingSafeEqual(want, await scrypt(pw, Buffer.from(salt, "base64"), { N: Number(n) }));
}

// Checked when an email is unknown, so a wrong email takes as long as a wrong password.
export const DUMMY_HASH = `scrypt$${N}$${Buffer.alloc(16).toString("base64")}$${Buffer.alloc(32).toString("base64")}`;
