"use server";
import { DateTime } from "luxon";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { APPS, isApp, isPlan, PLANS } from "@/lib/apps";
import { requireBusiness, requireUser, tooMany } from "@/lib/auth";
import { createBooking, nextSteps } from "@/lib/booking";
import { bookingByRef } from "@/lib/data";
import { db, one, q } from "@/lib/db";
import { parseClock, WEEKDAYS } from "@/lib/format";
import { cents, FormError, guard, int, isUuid, text, type FormState } from "@/lib/form";
import { mail, messages } from "@/lib/mail";
import type { Business, Service, Status } from "@/lib/types";

const done = (slug: string, ok: string): FormState => {
  revalidatePath(`/desk/${slug}`, "layout");
  return { ok };
};

function zone(fd: FormData) {
  const tz = text(fd, "timezone", "Time zone");
  if (!DateTime.local({ zone: tz }).isValid) throw new FormError("Pick a time zone from the list.");
  return tz;
}

function currency(fd: FormData) {
  const c = text(fd, "currency", "Currency", { max: 3 }).toUpperCase();
  if (!Intl.supportedValuesOf("currency").includes(c)) throw new FormError("Pick a currency from the list.");
  return c;
}

export async function openBusiness(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const user = await requireUser("/business/new");
    const app = fd.get("app");
    if (!isApp(app)) throw new FormError("Pick the app you belong on.");
    const cfg = APPS[app];
    const v = {
      name: text(fd, "name", "Business name", { max: 80 }), tagline: text(fd, "tagline", "One-line description", { max: 90, required: false }),
      address: text(fd, "address", "Street address", { max: 160 }), city: text(fd, "city", "City", { max: 60 }), country: text(fd, "country", "Country", { max: 60 }),
      timezone: zone(fd), currency: currency(fd), phone: text(fd, "phone", "Phone", { max: 40 }),
      licence: text(fd, "licence", cfg.licence ?? "Licence", { max: 60, required: !!cfg.licence }),
      person: text(fd, "person", "Your name on the calendar", { max: 80 }), title: text(fd, "title", "Job title", { max: 60, required: false }),
      service: text(fd, "service", "First service", { max: 80 }), category: String(fd.get("category")),
      minutes: int(fd, "minutes", "Length in minutes", 5, 600), price: cents(fd, "price", "Price"),
    };
    if (!cfg.categories.some((c) => c.key === v.category)) throw new FormError("Pick what kind of service it is.");
    if (await tooMany(`open:${user.id}`, 5, 1440)) throw new FormError("That's a lot of new businesses for one day. Try again tomorrow.");

    const base = v.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "business";
    const reserved = ["find"];
    const taken = await one("select 1 from businesses where slug = $1", [base]);
    const slug = taken || reserved.includes(base) ? `${base}-${crypto.randomUUID().slice(0, 5)}` : base;

    await (await db()).tx(async (t) => {
      const [b] = await t<{ id: string }>(
        `insert into businesses (app, slug, name, owner_id, tagline, city, country, address, timezone, currency, phone, licence)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`,
        [app, slug, v.name, user.id, v.tagline, v.city, v.country, v.address, v.timezone, v.currency, v.phone, v.licence],
      );
      const [s] = await t<{ id: string }>("insert into staff (business_id, name, title) values ($1, $2, $3) returning id", [b.id, v.person, v.title]);
      const [sv] = await t<{ id: string }>(
        "insert into services (business_id, category, name, duration_min, price_cents) values ($1, $2, $3, $4, $5) returning id",
        [b.id, v.category, v.service, v.minutes, v.price],
      );
      await t("insert into staff_services values ($1, $2)", [s.id, sv.id]);
      await t("insert into staff_hours (staff_id, weekday, start_min, end_min) select $1, d, 540, 1020 from generate_series(1, 5) d", [s.id]);
    });
    redirect(`/desk/${slug}?welcome=1`);
  });
}

export async function setStatus(slug: string, ref: string, to: Status): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const b = await bookingByRef(String(ref));
    if (!b || b.business_id !== biz.id) throw new FormError("That booking isn't in this diary.");
    if (!nextSteps(b).some((n) => n.to === to)) throw new FormError("That booking has changed. Refresh and look again.");
    const row = await one("update bookings set status = $2 where id = $1 and status = $3 returning id", [b.id, to, b.status]);
    if (!row) throw new FormError("That booking has changed. Refresh and look again.");
    const view = (await bookingByRef(b.ref))!;
    const m = messages.status(view);
    if (m) await mail(view.customer_email, m.subject, m.body);
    return done(slug, "Saved");
  });
}

export async function deskBook(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const id = fd.get("service");
    const service = isUuid(id) && (await one<Service>("select * from services where id = $1 and business_id = $2", [id, biz.id]));
    if (!service) throw new FormError("Pick a service first.");
    const staff = fd.get("staff");
    if (staff && !isUuid(staff)) throw new FormError("Pick someone from the list.");
    const b = await createBooking(await db(), {
      biz, service, staffId: staff ? String(staff) : null, start: Number(fd.get("start")), source: "desk",
      note: text(fd, "note", "Note", { max: 1000, required: false }),
      customer: { id: null, name: text(fd, "name", "Customer name"), email: "", phone: text(fd, "phone", "Phone", { max: 40, required: false }) },
    });
    const date = DateTime.fromJSDate(b.starts_at, { zone: biz.timezone }).toISODate();
    redirect(`/desk/${slug}?date=${date}&b=${b.ref}`);
  });
}

export async function saveService(slug: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const category = String(fd.get("category"));
    if (!APPS[biz.app].categories.some((c) => c.key === category)) throw new FormError("Pick a category.");
    const rhythm = String(fd.get("rhythm") ?? "").trim() ? int(fd, "rhythm", "Come back every", 1, 260) : null;
    const v = [
      category, text(fd, "name", "Name", { max: 80 }), text(fd, "description", "Description", { max: 240, required: false }),
      int(fd, "minutes", "Length in minutes", 5, 600), int(fd, "buffer", "Clean-up minutes", 0, 180), cents(fd, "price", "Price"), rhythm, fd.get("active") === "on",
    ];
    const staff = fd.getAll("staff").filter(isUuid);
    await (await db()).tx(async (t) => {
      const [row] = id
        ? await t<{ id: string }>(
            `update services set category=$3, name=$4, description=$5, duration_min=$6, buffer_min=$7, price_cents=$8, rhythm_weeks=$9, active=$10
             where id = $1 and business_id = $2 returning id`, [id, biz.id, ...v])
        : await t<{ id: string }>(
            `insert into services (business_id, category, name, description, duration_min, buffer_min, price_cents, rhythm_weeks, active, sort)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,(select coalesce(max(sort), 0) + 1 from services where business_id = $1)) returning id`, [biz.id, ...v]);
      if (!row) throw new FormError("That service is gone.");
      await t("delete from staff_services where service_id = $1", [row.id]);
      await t("insert into staff_services select s.id, $1 from staff s where s.business_id = $2 and s.id::text = any($3::text[])", [row.id, biz.id, staff]);
    });
    return done(slug, staff.length ? "Saved" : "Saved. Nobody offers it yet, so it can't be booked.");
  });
}

async function checkSeats(biz: Business, exceptId?: string) {
  const plan = PLANS[isPlan(biz.plan) ? biz.plan : "solo"];
  const row = await one<{ n: number }>("select count(*)::int as n from staff where business_id = $1 and active and ($2::text is null or id::text <> $2)", [biz.id, exceptId ?? null]);
  if (row!.n >= plan.seats) throw new FormError(`The ${plan.name} plan has ${plan.seats === 1 ? "one calendar" : `${plan.seats} calendars`}. Move up a plan to add another.`);
}

export async function saveStaff(slug: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const active = id ? fd.get("active") === "on" : true;
    const v = [text(fd, "name", "Name", { max: 80 }), text(fd, "title", "Job title", { max: 60, required: false }), text(fd, "bio", "Bio", { max: 280, required: false })];

    // Hours arrive as "09:00-13:00, 14:00-17:30" per weekday.
    const hours = WEEKDAYS.flatMap((day, i) => {
      const raw = String(fd.get(`day${i + 1}`) ?? "").trim();
      if (!raw) return [];
      const ranges = raw.split(",").map((part) => {
        const [a, b, extra] = part.trim().split(/\s*[-–]\s*/).map(parseClock);
        if (a == null || b == null || extra !== undefined || b <= a || a > 1439) throw new FormError(`${day}: write hours like 09:00-13:00, 14:00-17:30.`);
        return { weekday: i + 1, a, b };
      }).sort((x, y) => x.a - y.a);
      if (ranges.some((r, n) => n && r.a < ranges[n - 1].b)) throw new FormError(`${day}: those hours overlap.`);
      return ranges;
    });

    if (active) await checkSeats(biz, id ?? undefined);
    await (await db()).tx(async (t) => {
      const [row] = id
        ? await t<{ id: string }>("update staff set name=$3, title=$4, bio=$5, active=$6 where id = $1 and business_id = $2 returning id", [id, biz.id, ...v, active])
        : await t<{ id: string }>("insert into staff (business_id, name, title, bio, sort) values ($1,$2,$3,$4,(select coalesce(max(sort), 0) + 1 from staff where business_id = $1)) returning id", [biz.id, ...v]);
      if (!row) throw new FormError("That person is gone from the team.");
      await t("delete from staff_hours where staff_id = $1", [row.id]);
      for (const h of hours) await t("insert into staff_hours (staff_id, weekday, start_min, end_min) values ($1,$2,$3,$4)", [row.id, h.weekday, h.a, h.b]);
      if (!id) await t("insert into staff_services select $1, id from services where business_id = $2", [row.id, biz.id]);
    });
    return done(slug, id ? "Saved" : "Added. They offer every service until you change that.");
  });
}

export async function addTimeOff(slug: string, staffId: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const from = DateTime.fromISO(String(fd.get("from")), { zone: biz.timezone });
    const to = DateTime.fromISO(String(fd.get("to")), { zone: biz.timezone });
    if (!from.isValid || !to.isValid) throw new FormError("Pick both dates.");
    if (to < from) throw new FormError("The last day is before the first.");
    const until = to.plus({ days: 1 }).startOf("day");
    if (!isUuid(staffId)) throw new FormError("That person is gone from the team.");
    const row = await one(
      "insert into time_off (staff_id, starts_at, ends_at, reason) select id, $3, $4, $5 from staff where id = $1 and business_id = $2 returning id",
      [staffId, biz.id, from.startOf("day").toISO(), until.toISO(), text(fd, "reason", "Reason", { max: 80, required: false })],
    );
    if (!row) throw new FormError("That person is gone from the team.");
    const clash = await one<{ n: number }>(
      "select count(*)::int as n from bookings where staff_id = $1 and status in ('pending', 'confirmed') and starts_at < $3 and ends_at > $2",
      [staffId, from.startOf("day").toISO(), until.toISO()],
    );
    return done(slug, clash!.n ? `Blocked out. ${clash!.n} existing booking${clash!.n > 1 ? "s" : ""} in that time still need${clash!.n > 1 ? "" : "s"} moving.` : "Blocked out.");
  });
}

export async function removeTimeOff(slug: string, id: string) {
  const { biz } = await requireBusiness(slug);
  if (isUuid(id)) await q("delete from time_off t using staff s where t.id = $1 and s.id = t.staff_id and s.business_id = $2", [id, biz.id]);
  revalidatePath(`/desk/${slug}`, "layout");
}

export async function saveSettings(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const cfg = APPS[biz.app];
    const licence = text(fd, "licence", cfg.licence ?? "Licence", { max: 60, required: !!cfg.licence });
    // A new licence number has to be checked again before the listing goes back up.
    const recheck = !!cfg.licence && licence !== biz.licence && biz.status === "live";
    await q(
      `update businesses set name=$2, tagline=$3, about=$4, address=$5, city=$6, country=$7, phone=$8, licence=$9,
         auto_confirm=$10, cancel_hours=$11, lead_minutes=$12, status = case when $13 then 'pending' else status end where id = $1`,
      [biz.id, text(fd, "name", "Business name", { max: 80 }), text(fd, "tagline", "One-line description", { max: 90, required: false }),
        text(fd, "about", "About", { max: 1200, required: false }), text(fd, "address", "Street address", { max: 160 }), text(fd, "city", "City", { max: 60 }),
        text(fd, "country", "Country", { max: 60 }), text(fd, "phone", "Phone", { max: 40 }), licence, fd.get("auto") === "on",
        int(fd, "cancel", "Cancellation notice", 0, 336), int(fd, "lead", "Shortest notice", 0, 336) * 60, recheck],
    );
    return done(slug, recheck ? "Saved. We'll check the new licence number, and your listing is hidden until then." : "Saved");
  });
}

export async function replyReview(slug: string, id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    if (!isUuid(id)) throw new FormError("That review is gone.");
    await q("update reviews set reply = $3 where id = $1 and business_id = $2", [id, biz.id, text(fd, "reply", "Reply", { max: 600, required: false })]);
    return done(slug, "Saved");
  });
}
