import "server-only";
import { after } from "next/server";
import { q } from "./db";
import { dayLong, time } from "./format";
import type { BookingView } from "./data";

export const baseUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** Every message is written to the outbox first, so nothing is lost when the mail service is down. */
export async function mail(to: string, subject: string, body: string) {
  if (!to) return;
  await q("insert into outbox (recipient, subject, body) values ($1, $2, $3)", [to, subject, body]);
  after(flushOutbox);
}

export async function flushOutbox() {
  const { RESEND_API_KEY: key, EMAIL_FROM: from } = process.env;
  if (!key || !from) return 0;
  // Claiming a row by stamping sent_at stops two workers sending the same message.
  const rows = await q<{ id: string; recipient: string; subject: string; body: string }>(
    `update outbox set sent_at = now(), error = null where id in (
       select id from outbox where sent_at is null and created_at > now() - interval '1 day' and recipient not like '%.demo'
       order by created_at limit 20 for update skip locked)
     returning id, recipient, subject, body`,
  );
  let sent = 0;
  for (const m of rows) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": m.id },
        body: JSON.stringify({ from, to: m.recipient, subject: m.subject, text: m.body }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
      sent++;
    } catch (e) {
      await q("update outbox set sent_at = null, error = $2 where id = $1", [m.id, String(e)]);
    }
  }
  return sent;
}

const when = (b: BookingView) => `${dayLong(b.starts_at, b.timezone)} at ${time(b.starts_at, b.timezone)} (${b.city} time)`;
const link = (b: BookingView) => `${baseUrl()}/booking/${b.ref}`;

// What someone wrote in the note stays out of email: it can be medical.
export const messages = {
  booked: (b: BookingView) =>
    b.status === "pending"
      ? { subject: `${b.business} has your request`, body: `You asked for ${b.service_name} with ${b.staff_name} on ${when(b)}.\n\n${b.business} will confirm shortly. We'll email you when they do.\n\n${link(b)}` }
      : { subject: `Booked: ${b.business}, ${dayLong(b.starts_at, b.timezone)}`, body: `${b.service_name} with ${b.staff_name}\n${when(b)}\n${b.address}, ${b.city}\n\nChange or cancel: ${link(b)}` },
  newAtDesk: (b: BookingView) => ({
    subject: b.status === "pending" ? `To confirm: ${b.service_name}` : `New booking: ${b.service_name}`,
    body: `${b.customer_name}, with ${b.staff_name}\n${when(b)}\n\nOpen the diary: ${baseUrl()}/desk/${b.slug}`,
  }),
  moved: (b: BookingView) => ({ subject: `Moved: ${b.business}`, body: `${b.service_name} with ${b.staff_name} is now ${when(b)}.\n\n${link(b)}` }),
  status: (b: BookingView) => {
    const line = { confirmed: "is confirmed", declined: "couldn't be taken", cancelled: "is cancelled" }[b.status as "confirmed"];
    return line ? { subject: `Your booking at ${b.business} ${line}`, body: `${b.service_name} with ${b.staff_name}\n${when(b)}\n\n${link(b)}` } : null;
  },
  reminder: (b: BookingView) => ({ subject: `Coming up: ${b.business}, ${time(b.starts_at, b.timezone)}`, body: `${b.service_name} with ${b.staff_name}\n${when(b)}\n${b.address}, ${b.city}\n\n${link(b)}` }),
};
