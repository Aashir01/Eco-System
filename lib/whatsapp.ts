import type { BookingView } from "./data";
import { dayLong, time } from "./format";
import type { T } from "./i18n/core";

const CODES: Record<string, string> = { pakistan: "92", "united arab emirates": "971", uae: "971", "united kingdom": "44", uk: "44", "saudi arabia": "966", qatar: "974", india: "91", bangladesh: "880" };

/** A number the way WhatsApp wants it: country code first, digits only. Null when it can't be one. */
export function dial(phone: string, country: string): string | null {
  const raw = phone.trim(), digits = raw.replace(/\D/g, "");
  const code = CODES[country.trim().toLowerCase()];
  const full = raw.startsWith("+") ? digits.replace(/^(92|44|971|966|974)0/, "$1") : digits.startsWith("00") ? digits.slice(2)
    : digits.startsWith("0") ? code && code + digits.slice(1) : code && (digits.startsWith(code) && digits.length > 10 ? digits : code + digits);
  if (!full || !/^[1-9]\d{8,14}$/.test(full)) return null;
  // Landlines in Pakistan have no WhatsApp, so a button for one would go nowhere.
  return full.startsWith("92") && !/^923\d{9}$/.test(full) ? null : full;
}

/** Opens WhatsApp with the words written. The person still presses send. */
export function reach(phone: string, country: string, text: string) {
  const n = dial(phone, country);
  return n && `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

/** What the desk would tell a customer about a booking, in the customer's language. */
export function aboutBooking(b: BookingView, t: T, site: string) {
  const vars = { name: b.customer_name, place: b.business, service: b.service_name, who: b.staff_name, day: dayLong(b.starts_at, b.timezone, t.lang), time: time(b.starts_at, b.timezone) };
  const words = b.status === "confirmed" ? t("Hello {name}, this is {place}. Your booking is confirmed: {service} with {who} on {day} at {time}.", vars)
    : b.status === "pending" ? t("Hello {name}, this is {place}. You asked for {service} with {who} on {day} at {time}.", vars)
      : b.status === "cancelled" || b.status === "declined" ? t("Hello {name}, this is {place}. Your booking for {service} on {day} at {time} won't go ahead.", vars) : null;
  return words && (b.customer_id && b.status === "confirmed" ? `${words}\n${t("Change or cancel:")} ${site}/booking/${b.ref}` : words);
}

export const aboutTurn = (o: { name: string; number: number; id: string }, place: string, t: T, site: string) =>
  `${t("Hello {name}, this is {place}. Your turn is near. Your token is {n}, so please come now.", { name: o.name, place, n: o.number })}\n${site}/token/${o.id}`;
