import { BookingError } from "./booking";

export type FormState = { error?: string; ok?: string } | null;

/** Thrown for anything the person can fix. The message goes on the form. */
export class FormError extends Error {}

export function text(fd: FormData, key: string, label: string, o: { max?: number; required?: boolean } = {}) {
  const v = String(fd.get(key) ?? "").trim();
  if (!v && o.required !== false) throw new FormError(`${label} is missing.`);
  if (v.length > (o.max ?? 120)) throw new FormError(`${label} is too long. Keep it under ${o.max ?? 120} characters.`);
  return v;
}

export function int(fd: FormData, key: string, label: string, min: number, max: number) {
  const raw = String(fd.get(key) ?? "").trim();
  const v = Number(raw);
  if (!raw || !Number.isInteger(v) || v < min || v > max) throw new FormError(`${label} should be a whole number from ${min} to ${max}.`);
  return v;
}

export function cents(fd: FormData, key: string, label: string) {
  const raw = String(fd.get(key) ?? "").trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw)) throw new FormError(`${label} should be an amount like 45 or 45.50.`);
  return Math.round(Number(raw) * 100);
}

export function email(fd: FormData) {
  const v = text(fd, "email", "Email", { max: 200 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new FormError("That email doesn't look right.");
  return v;
}

export function password(fd: FormData) {
  const v = String(fd.get("password") ?? "");
  if (v.length < 8) throw new FormError("Use at least 8 characters for the password.");
  if (v.length > 200) throw new FormError("That password is too long.");
  return v;
}

/** Who was picked on a booking form: a person, any woman on the team, or anyone. */
export function pickedStaff(fd: FormData): { staffId: string | null; women: boolean } {
  const v = fd.get("staff");
  if (!v) return { staffId: null, women: false };
  if (v === "women") return { staffId: null, women: true };
  if (!isUuid(v)) throw new FormError("Pick someone from the list.");
  return { staffId: v, women: false };
}

/** Turns expected errors into a message on the form. Redirects and real faults pass through. */
export async function guard(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof FormError || e instanceof BookingError) return { error: e.message };
    throw e;
  }
}

export const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
