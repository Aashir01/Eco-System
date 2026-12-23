import "server-only";
import { after } from "next/server";
import { q } from "./db";
import { dayLong, time, whereIs } from "./format";
import type { BookingView } from "./data";
import type { T } from "./i18n/core";
import { mark } from "./i18n/core";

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

const when = (b: BookingView, t: T) => t("{day} at {time} ({city} time)", { day: dayLong(b.starts_at, b.timezone, t.lang), time: time(b.starts_at, b.timezone), city: b.city });
const what = (b: BookingView, t: T) => t("{service} with {who}", { service: b.service_name, who: b.staff_name });
const link = (b: BookingView) => `${baseUrl()}/booking/${b.ref}`;
const STATUS = { confirmed: mark("Your booking at {place} is confirmed"), declined: mark("Your booking at {place} couldn't be taken"), cancelled: mark("Your booking at {place} is cancelled") };

// Each takes the reader's own language, which isn't always the language of whoever pressed the button.
// What someone wrote in the note stays out of email: it can be medical.
export const messages = {
  booked: (b: BookingView, t: T) =>
    b.status === "pending"
      ? {
          subject: t("{place} has your request", { place: b.business }),
          body: `${t("You asked for {service} with {who} on {when}.", { service: b.service_name, who: b.staff_name, when: when(b, t) })}\n\n${t("{place} will confirm shortly. We'll email you when they do.", { place: b.business })}\n\n${link(b)}`,
        }
      : {
          subject: t("Booked: {place}, {day}", { place: b.business, day: dayLong(b.starts_at, b.timezone, t.lang) }),
          body: `${what(b, t)}\n${when(b, t)}\n${whereIs(b)}\n\n${t("Change or cancel:")} ${link(b)}`,
        },
  newAtDesk: (b: BookingView, t: T) => ({
    subject: b.status === "pending" ? t("To confirm: {service}", { service: b.service_name }) : t("New booking: {service}", { service: b.service_name }),
    body: `${t("{customer}, with {who}", { customer: b.customer_name, who: b.staff_name })}\n${when(b, t)}\n\n${t("Open the diary:")} ${baseUrl()}/desk/${b.slug}`,
  }),
  moved: (b: BookingView, t: T) => ({
    subject: t("Moved: {place}", { place: b.business }),
    body: `${t("{service} with {who} is now {when}.", { service: b.service_name, who: b.staff_name, when: when(b, t) })}\n\n${link(b)}`,
  }),
  status: (b: BookingView, t: T) => {
    const line = STATUS[b.status as "confirmed"];
    return line ? { subject: t(line, { place: b.business }), body: `${what(b, t)}\n${when(b, t)}\n\n${link(b)}` } : null;
  },
  reminder: (b: BookingView, t: T) => ({
    subject: t("Coming up: {place}, {time}", { place: b.business, time: time(b.starts_at, b.timezone) }),
    body: `${what(b, t)}\n${when(b, t)}\n${whereIs(b)}\n\n${link(b)}`,
  }),
};
