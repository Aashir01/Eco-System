"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, tooMany } from "@/lib/auth";
import { BookingError, canChange, canReview, createBooking, moveBooking } from "@/lib/booking";
import { bookingByRef } from "@/lib/data";
import { db, isDuplicate, one, q } from "@/lib/db";
import { FormError, int, isUuid, pickedStaff, text, type FormState } from "@/lib/form";
import { mail, messages } from "@/lib/mail";
import type { Business, Service } from "@/lib/types";
import { getT, tFor } from "@/lib/i18n/server";
import { mark } from "@/lib/i18n/core";
import { guard } from "@/lib/guard";

async function serviceAndBusiness(serviceId: unknown) {
  if (!isUuid(serviceId)) throw new FormError("Pick a service first.");
  const service = await one<Service>("select * from services where id = $1", [serviceId]);
  const biz = service && (await one<Business>("select * from businesses where id = $1", [service.business_id]));
  if (!service || !biz) throw new FormError("That service isn't offered any more.");
  return { service, biz };
}


export async function book(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const user = await requireUser(String(fd.get("back") ?? "/account"));
    const { service, biz } = await serviceAndBusiness(fd.get("service"));
    const phone = text(fd, "phone", "Phone number", { max: 40 });
    const note = text(fd, "note", "Note", { max: 1000, required: false });
    if (await tooMany(`book:${user.id}`, 20, 60)) throw new FormError("That's a lot of bookings in an hour. Try again later.");
    const b = await createBooking(await db(), {
      biz, service, ...pickedStaff(fd), start: Number(fd.get("start")), note,
      customer: { id: user.id, name: user.name, email: user.email, phone }, source: "online",
    });
    if (phone !== user.phone) await q("update users set phone = $2 where id = $1", [user.id, phone]);
    const view = (await bookingByRef(b.ref))!;
    const mine = messages.booked(view, await getT());
    await mail(user.email, mine.subject, mine.body);
    const desk = messages.newAtDesk(view, tFor(view.owner_lang));
    await mail(view.owner_email, desk.subject, desk.body);
    redirect(`/booking/${b.ref}?new=1`);
  });
}

async function mine(ref: unknown) {
  const user = await requireUser(`/booking/${encodeURIComponent(String(ref))}`);
  const b = await bookingByRef(String(ref));
  if (!b || b.customer_id !== user.id) throw new FormError("We can't find that booking.");
  return { user, b };
}

export async function move(ref: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { b } = await mine(ref);
    const { service, biz } = await serviceAndBusiness(b.service_id);
    await moveBooking(await db(), { booking: b, biz, service, start: Number(fd.get("start")) });
    const view = (await bookingByRef(b.ref))!;
    const m = messages.moved(view, await getT());
    await mail(view.customer_email, m.subject, m.body);
    const theirs = tFor(view.owner_lang);
    await mail(view.owner_email, theirs(mark("Moved by the customer: {service}"), { service: view.service_name }), messages.newAtDesk(view, theirs).body);
    redirect(`/booking/${b.ref}?moved=1`);
  });
}

export async function cancel(ref: string): Promise<FormState> {
  return guard(async () => {
    const { b } = await mine(ref);
    if (!canChange(b, b)) throw new BookingError("It's too late to cancel this online. Call them instead.");
    const row = await one("update bookings set status = 'cancelled' where id = $1 and status in ('pending', 'confirmed') returning id", [b.id]);
    if (!row) throw new BookingError("This booking was already closed.");
    const view = (await bookingByRef(b.ref))!;
    const m = messages.status(view, await getT())!;
    await mail(view.customer_email, m.subject, m.body);
    const theirs = tFor(view.owner_lang);
    await mail(view.owner_email, theirs(mark("Cancelled by the customer: {service}"), { service: view.service_name }), messages.newAtDesk(view, theirs).body);
    revalidatePath(`/booking/${b.ref}`);
    return { ok: mark("Cancelled. The time is free again.") };
  });
}

export async function review(ref: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { user, b } = await mine(ref);
    if (!canReview(b)) throw new FormError("You can review this after the visit.");
    const rating = int(fd, "rating", "Rating", 1, 5);
    const body = text(fd, "body", "Review", { max: 1000, required: false });
    const [first, ...rest] = user.name.split(/\s+/);
    try {
      await q("insert into reviews (booking_id, business_id, customer_id, author, rating, body) values ($1, $2, $3, $4, $5, $6)", [
        b.id, b.business_id, user.id, [first, rest.at(-1)?.[0]?.concat(".")].filter(Boolean).join(" "), rating, body,
      ]);
    } catch (e) {
      if (isDuplicate(e)) throw new FormError("You've already reviewed this visit.");
      throw e;
    }
    revalidatePath(`/booking/${b.ref}`);
    return { ok: mark("Thanks. Your review is up.") };
  });
}

export async function toggleFavourite(businessId: string, path: string) {
  const user = await requireUser(path);
  if (!isUuid(businessId)) return;
  const gone = await one("delete from favourites where user_id = $1 and business_id = $2 returning 1 as x", [user.id, businessId]);
  if (!gone) await q("insert into favourites (user_id, business_id) select $1, id from businesses where id = $2 on conflict do nothing", [user.id, businessId]);
  revalidatePath(path);
}
