import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sha } from "@/lib/auth";
import { bookingByRef } from "@/lib/data";
import { q } from "@/lib/db";
import { refreshRates } from "@/lib/rates";
import { dayLong } from "@/lib/format";
import { baseUrl, flushOutbox, mail, messages } from "@/lib/mail";
import { tFor } from "@/lib/i18n/server";

/** Call hourly with "Authorization: Bearer $CRON_SECRET". Sends day-before reminders, warns owners whose plan is about to end, retries stuck email and keeps exchange rates fresh. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(Buffer.from(sha(given)), Buffer.from(sha(`Bearer ${secret}`)))) return new NextResponse(null, { status: 404 });
  const due = await q<{ ref: string }>(
    `update bookings set reminded_at = now() where status = 'confirmed' and reminded_at is null and customer_email <> ''
       and starts_at between now() + interval '1 hour' and now() + interval '24 hours'
       and created_at < now() - interval '2 hours' returning ref`,
  );
  for (const { ref } of due) {
    const b = (await bookingByRef(ref))!;
    const m = messages.reminder(b, tFor(b.customer_lang));
    await mail(b.customer_email, m.subject, m.body);
  }
  // Three days before a paid plan ends, once for each end date.
  const ending = await q<{ name: string; slug: string; plan_until: Date; timezone: string; email: string; lang: string }>(
    `update businesses b set plan_warned = b.plan_until from users u where u.id = b.owner_id and b.plan_until between now() and now() + interval '3 days'
       and b.plan_warned is distinct from b.plan_until returning b.name, b.slug, b.plan_until, b.timezone, u.email, u.lang`);
  for (const b of ending) {
    const t = tFor(b.lang);
    await mail(b.email, t("Your plan for {place} ends soon", { place: b.name }), `${t("It's paid until {day}. After that you're on Solo, and your bookings and team stay as they are.", { day: dayLong(b.plan_until, b.timezone, t.lang) })}\n\n${t("Pay for more time:")} ${baseUrl()}/desk/${b.slug}/plan`);
  }
  const rates = await refreshRates().catch((e) => { console.error("Exchange rates weren't refreshed:", e); return null; });
  return NextResponse.json({ reminded: due.length, ending: ending.length, sent: await flushOutbox(), rates });
}
