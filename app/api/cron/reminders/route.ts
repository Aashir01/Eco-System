import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sha } from "@/lib/auth";
import { bookingByRef } from "@/lib/data";
import { q } from "@/lib/db";
import { refreshRates } from "@/lib/rates";
import { flushOutbox, mail, messages } from "@/lib/mail";
import { tFor } from "@/lib/i18n/server";

/** Call hourly with "Authorization: Bearer $CRON_SECRET". Sends day-before reminders, retries stuck email and keeps exchange rates fresh. */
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
  const rates = await refreshRates().catch((e) => { console.error("Exchange rates weren't refreshed:", e); return null; });
  return NextResponse.json({ reminded: due.length, sent: await flushOutbox(), rates });
}
