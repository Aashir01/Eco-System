"use server";
import { DateTime } from "luxon";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { APPS, isApp, PLANS } from "@/lib/apps";
import { planOf } from "@/lib/plans";
import { newToken, requireBusiness, requireUser, sha, tooMany } from "@/lib/auth";
import { db, one, q } from "@/lib/db";
import { blockDays, bookAtDesk, changeStatus, moveAtDesk, replyTo } from "@/lib/desk";
import { parseClock, WEEKDAYS } from "@/lib/format";
import { cents, email, FormError, int, isUuid, pickedStaff, text, type FormState } from "@/lib/form";
import { baseUrl, mail } from "@/lib/mail";
import type { Business, Status } from "@/lib/types";
import { mark, msg, type Msg } from "@/lib/i18n/core";
import { tFor, getT } from "@/lib/i18n/server";
import { guard } from "@/lib/guard";

const done = (slug: string, ok: string | Msg) => {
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

function point(fd: FormData): [number, number] | [null, null] {
  const raw = [fd.get("lat"), fd.get("lng")].map((v) => String(v ?? "").trim());
  if (!raw[0] && !raw[1]) return [null, null];
  const [lat, lng] = raw.map(Number);
  if (raw.some((v) => !v) || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) throw new FormError("The map position should be two numbers, like 31.5161 and 74.3436.");
  return [lat, lng];
}

export async function openBusiness(_: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const user = await requireUser("/business/new");
    const app = fd.get("app");
    if (!isApp(app)) throw new FormError("Pick the app you belong on.");
    const cfg = APPS[app];
    const v = {
      name: text(fd, "name", "Business name", { max: 80 }), tagline: text(fd, "tagline", "One-line description", { max: 90, required: false }),
      address: text(fd, "address", "Street address", { max: 160 }), city: text(fd, "city", "City", { max: 60 }), area: text(fd, "area", "Area", { max: 60, required: false }), country: text(fd, "country", "Country", { max: 60 }),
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
        `insert into businesses (app, slug, name, owner_id, tagline, city, country, address, timezone, currency, phone, licence, area)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
        [app, slug, v.name, user.id, v.tagline, v.city, v.country, v.address, v.timezone, v.currency, v.phone, v.licence, v.area],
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
    await changeStatus(biz, String(ref), to);
    return done(slug, mark("Saved##form"));
  });
}

const dayOf = (at: Date, biz: Business) => DateTime.fromJSDate(at, { zone: biz.timezone }).toISODate();

export async function deskMove(slug: string, ref: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const b = await moveAtDesk(biz, String(ref), Number(fd.get("start")), pickedStaff(fd).staffId);
    redirect(`/desk/${slug}?date=${dayOf(b.starts_at, biz)}&b=${b.ref}`);
  });
}

export async function deskBook(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const b = await bookAtDesk(biz, {
      serviceId: fd.get("service"), ...pickedStaff(fd), start: Number(fd.get("start")), note: text(fd, "note", "Note", { max: 1000, required: false }),
      name: text(fd, "name", "Customer name"), phone: text(fd, "phone", "Phone", { max: 40, required: false }),
    });
    redirect(`/desk/${slug}?date=${dayOf(b.starts_at, biz)}&b=${b.ref}`);
  });
}

export async function saveService(slug: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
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
    return done(slug, staff.length ? mark("Saved##form") : mark("Saved. Nobody offers it yet, so it can't be booked."));
  });
}

async function checkSeats(biz: Business, exceptId?: string) {
  const plan = PLANS[planOf(biz)];
  const row = await one<{ n: number }>("select count(*)::int as n from staff where business_id = $1 and active and ($2::text is null or id::text <> $2)", [biz.id, exceptId ?? null]);
  if (row!.n >= plan.seats) throw plan.seats === 1 ? new FormError("The {label} plan has one calendar. Move up a plan to add another.", { label: plan.name }) : new FormError("The {label} plan has {n} calendars. Move up a plan to add another.", { label: plan.name, n: plan.seats });
}

export async function saveStaff(slug: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    const active = id ? fd.get("active") === "on" : true;
    const v = [text(fd, "name", "Name", { max: 80 }), text(fd, "title", "Job title", { max: 60, required: false }), text(fd, "bio", "Bio", { max: 280, required: false }),
      ["woman", "man"].find((g) => g === fd.get("gender")) ?? null];

    // Hours arrive as "09:00-13:00, 14:00-17:30" per weekday.
    const hours = WEEKDAYS.flatMap((day, i) => {
      const raw = String(fd.get(`day${i + 1}`) ?? "").trim();
      if (!raw) return [];
      const ranges = raw.split(",").map((part) => {
        const [a, b, extra] = part.trim().split(/\s*[-–]\s*/).map(parseClock);
        if (a == null || b == null || extra !== undefined || b <= a || a > 1439) throw new FormError("{label}: write hours like 09:00-13:00, 14:00-17:30.", { label: day });
        return { weekday: i + 1, a, b };
      }).sort((x, y) => x.a - y.a);
      if (ranges.some((r, n) => n && r.a < ranges[n - 1].b)) throw new FormError("{label}: those hours overlap.", { label: day });
      return ranges;
    });

    if (active) await checkSeats(biz, id ?? undefined);
    await (await db()).tx(async (t) => {
      const [row] = id
        ? await t<{ id: string }>("update staff set name=$3, title=$4, bio=$5, gender=$6, active=$7 where id = $1 and business_id = $2 returning id", [id, biz.id, ...v, active])
        : await t<{ id: string }>("insert into staff (business_id, name, title, bio, gender, sort) values ($1,$2,$3,$4,$5,(select coalesce(max(sort), 0) + 1 from staff where business_id = $1)) returning id", [biz.id, ...v]);
      if (!row) throw new FormError("That person is gone from the team.");
      await t("delete from staff_hours where staff_id = $1", [row.id]);
      for (const h of hours) await t("insert into staff_hours (staff_id, weekday, start_min, end_min) values ($1,$2,$3,$4)", [row.id, h.weekday, h.a, h.b]);
      if (!id) await t("insert into staff_services select $1, id from services where business_id = $2", [row.id, biz.id]);
    });
    return done(slug, id ? mark("Saved##form") : mark("Added. They offer every service until you change that."));
  });
}

export async function addTimeOff(slug: string, staffId: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    const n = await blockDays(biz, staffId, String(fd.get("from")), String(fd.get("to")), text(fd, "reason", "Reason", { max: 80, required: false }));
    return done(slug, !n ? mark("Blocked out.") : n === 1 ? mark("Blocked out. One booking in that time still needs moving.") : msg("Blocked out. {n} bookings in that time still need moving.", { n }));
  });
}

export async function removeTimeOff(slug: string, id: string) {
  const { biz } = await requireBusiness(slug, "owner");
  if (isUuid(id)) await q("delete from time_off t using staff s where t.id = $1 and s.id = t.staff_id and s.business_id = $2", [id, biz.id]);
  revalidatePath(`/desk/${slug}`, "layout");
}

export async function saveSettings(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    const cfg = APPS[biz.app];
    const licence = text(fd, "licence", cfg.licence ?? "Licence", { max: 60, required: !!cfg.licence });
    // A new licence number has to be checked again before the listing goes back up.
    const recheck = !!cfg.licence && licence !== biz.licence && biz.status === "live";
    await q(
      `update businesses set name=$2, tagline=$3, about=$4, address=$5, city=$6, country=$7, phone=$8, licence=$9,
         auto_confirm=$10, cancel_hours=$11, lead_minutes=$12, area=$14, audience=$15, lat=$16, lng=$17, walkins=$18, status = case when $13 then 'pending' else status end where id = $1`,
      [biz.id, text(fd, "name", "Business name", { max: 80 }), text(fd, "tagline", "One-line description", { max: 90, required: false }),
        text(fd, "about", "About", { max: 1200, required: false }), text(fd, "address", "Street address", { max: 160 }), text(fd, "city", "City", { max: 60 }),
        text(fd, "country", "Country", { max: 60 }), text(fd, "phone", "Phone", { max: 40 }), licence, fd.get("auto") === "on",
        int(fd, "cancel", "Cancellation notice", 0, 336), int(fd, "lead", "Shortest notice", 0, 336) * 60, recheck,
        text(fd, "area", "Area", { max: 60, required: false }), ["women", "men"].find((x) => x === fd.get("audience")) ?? "everyone", ...point(fd), fd.get("walkins") === "on"],
    );
    return done(slug, recheck ? mark("Saved. We'll check the new licence number, and your listing is hidden until then.") : mark("Saved##form"));
  });
}

export async function replyReview(slug: string, id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    await replyTo(biz, id, text(fd, "reply", "Reply", { max: 600, required: false }));
    return done(slug, mark("Saved##form"));
  });
}

/** Reception sees the diary, customers and reviews. Money, prices, hours and settings stay with the owner. */
export async function inviteMember(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { user, biz } = await requireBusiness(slug, "owner");
    const to = email(fd);
    if (await tooMany(`invite:${user.id}`, 20, 1440)) throw new FormError("That's a lot of invitations for one day. Try again tomorrow.");
    if (await one("select 1 from members m join users u on u.id = m.user_id where m.business_id = $1 and lower(u.email) = $2", [biz.id, to])) throw new FormError("They already have a login here.");
    const token = newToken();
    await q("delete from invites where business_id = $1 and (email = $2 or expires_at < now())", [biz.id, to]);
    await q("insert into invites (token_hash, business_id, email, expires_at) values ($1, $2, $3, now() + interval '7 days')", [sha(token), biz.id, to]);
    const link = `${baseUrl()}/invite/${token}`;
    // Someone with an account reads it in their language. Anyone else gets the language of whoever invited them.
    const known = await one<{ lang: string }>("select lang from users where lower(email) = $1", [to]);
    const t = known ? tFor(known.lang) : await getT();
    await mail(to, t("{place} wants to add you to their desk", { place: biz.name }), `${t("You'll be able to see the diary and take bookings.")}\n\n${t("Accept within 7 days:")} ${link}\n\n${t("If you weren't expecting this, ignore it.")}`);
    revalidatePath(`/desk/${slug}`, "layout");
    return { ok: msg("Sent. If the email doesn't arrive, give them this link: {link}", { link }) };
  });
}

export async function acceptInvite(token: string, _: FormState, __: FormData): Promise<FormState> {
  return guard(async () => {
    const user = await requireUser(`/invite/${token}`);
    // The invitation is for one address, so a forwarded link doesn't open the diary to anyone else.
    const inv = await one<{ business_id: string; slug: string; owner_id: string }>(
      "delete from invites i using businesses b where i.token_hash = $1 and i.expires_at > now() and i.email = lower($2) and b.id = i.business_id returning i.business_id, b.slug, b.owner_id", [sha(token), user.email]);
    if (!inv) throw new FormError("This invitation has run out, or it was sent to a different email address.");
    if (inv.owner_id !== user.id) await q("insert into members (business_id, user_id) values ($1, $2) on conflict do nothing", [inv.business_id, user.id]);
    redirect(`/desk/${inv.slug}`);
  });
}

export async function removeMember(slug: string, userId: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    if (isUuid(userId)) await q("delete from members where business_id = $1 and user_id = $2", [biz.id, userId]);
    return done(slug, mark("Removed"));
  });
}

export async function reportReview(slug: string, id: string, _: FormState, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug);
    const why = text(fd, "why", "Reason", { max: 300 });
    const row = isUuid(id) && (await one("update reviews set reported = $3 where id = $1 and business_id = $2 and hidden_reason is null returning id", [id, biz.id, why]));
    if (!row) throw new FormError("That review is gone.");
    return done(slug, mark("Reported. We'll read it and decide."));
  });
}

const MAX_PHOTOS = 8;

export async function addPhoto(slug: string, fd: FormData): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    const file = fd.get("photo");
    if (!(file instanceof File) || !file.size) throw new FormError("Pick a photo first.");
    // Re-encoding also drops the hidden details phones add, such as where the photo was taken.
    const at = async (width: number, quality: number) => sharp(input).rotate().resize({ width, height: width, fit: "inside", withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true });
    const input = Buffer.from(await file.arrayBuffer());
    let large, small;
    try {
      [large, small] = await Promise.all([at(1600, 80), at(640, 74)]);
    } catch {
      throw new FormError("We couldn't read {file}. Use a JPEG or PNG.", { file: file.name });
    }
    const row = await one(
      `insert into photos (business_id, sort, width, height, large, small)
       select $1, coalesce(max(sort), 0) + 1, $2, $3, $4, $5 from photos where business_id = $1 having count(*) < ${MAX_PHOTOS} returning id`,
      [biz.id, large.info.width, large.info.height, large.data, small.data]);
    if (!row) throw new FormError("You can have {n} photos. Delete one to add another.", { n: MAX_PHOTOS });
    return done(slug, mark("Added"));
  });
}

export async function deletePhoto(slug: string, id: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    if (isUuid(id)) await q("delete from photos where id = $1 and business_id = $2", [id, biz.id]);
    return done(slug, mark("Deleted"));
  });
}

export async function coverPhoto(slug: string, id: string): Promise<FormState> {
  return guard(async () => {
    const { biz } = await requireBusiness(slug, "owner");
    if (isUuid(id)) await q("update photos set sort = (select min(sort) - 1 from photos where business_id = $2) where id = $1 and business_id = $2", [id, biz.id]);
    return done(slug, mark("Saved##form"));
  });
}
