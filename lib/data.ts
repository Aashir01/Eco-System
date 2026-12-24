import "server-only";
import type { AppKey } from "./apps";
import { convert, HOME, type Rates } from "./currency";
import { nextFree } from "./booking";
import { db, one, q } from "./db";
import type { Booking, Business, Card, Review, Service, Staff } from "./types";

const CARD = `
  select b.id, b.slug, b.app, b.name, b.tagline, b.city, b.area, b.address, b.currency, b.timezone, b.audience, b.walkins, b.lat, b.lng,
    (select id from photos where business_id = b.id order by sort, created_at limit 1) as cover,
    r.rating::float as rating, coalesce(r.n, 0)::int as reviews,
    v.from_cents::int as from_cents, coalesce(v.names, '[]'::jsonb) as service_names
  from businesses b
  left join lateral (select avg(rating) as rating, count(*) as n from reviews where business_id = b.id and hidden_reason is null) r on true
  left join lateral (
    select min(price_cents) filter (where price_cents > 0) as from_cents, jsonb_agg(name order by sort) as names
    from services where business_id = b.id and active and ($1::text is null or category = $1)
  ) v on true`;

export type Point = { lat: number; lng: number };
export type Listing = Card & { timezone: string; next: number | null; km: number | null };
export const SORTS = ["soonest", "near", "rating", "price"] as const;
export type Sort = (typeof SORTS)[number];
export const PAGE = 24;
/** Free times come from the diaries, not the database, so only this many matches are compared at once. */
export const MAX_MATCHES = 400;

export function kmBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export type Search = {
  app: AppKey; category?: string; city?: string; area?: string; text?: string; within?: number; sort?: Sort; near?: Point;
  women?: boolean; womenOnly?: boolean; page?: number; size?: number; rates?: Rates;
  /** The visitor's currency. Places that charge in it come first, since those are the ones in their country. */
  currency?: string;
};

export async function search(o: Search): Promise<{ list: Listing[]; total: number; capped: boolean }> {
  const home = o.currency ?? HOME.currency;
  const rows = await q<Card & { timezone: string; lat: number | null; lng: number | null }>(
    `${CARD}
     where b.status = 'live' and b.app = $2
       and ($1::text is null or v.names is not null)
       and ($3::text is null or b.city = $3) and ($6::text is null or b.area = $6)
       and ($4::text is null or b.name ilike $4 or b.tagline ilike $4 or b.address ilike $4 or b.area ilike $4 or b.city ilike $4
         or exists (select 1 from services s where s.business_id = b.id and s.active and s.name ilike $4)
         or exists (select 1 from staff s where s.business_id = b.id and s.active and s.name ilike $4))
       and (not $7::boolean or b.audience = 'women')
       and (not $8::boolean or exists (
         select 1 from staff s join staff_services x on x.staff_id = s.id join services sv on sv.id = x.service_id
         where s.business_id = b.id and s.active and s.gender = 'woman' and sv.active and ($1::text is null or sv.category = $1)))
     order by (b.currency = $5) desc, coalesce(r.rating, 0) desc, coalesce(r.n, 0) desc, b.name limit ${MAX_MATCHES}`,
    [o.category ?? null, o.app, o.city ?? null, o.text ? `%${o.text.replace(/[\\%_]/g, "\\$&")}%` : null, home, o.area ?? null, !!o.womenOnly, !!o.women],
  );
  const next = await nextFree(await db(), rows.map((r) => r.id), o.category, Date.now(), o.women);
  let out: Listing[] = rows.map(({ lat, lng, ...r }) => ({ ...r, next: next.get(r.id) ?? null, km: o.near && lat !== null && lng !== null ? kmBetween(o.near, { lat, lng }) : null }));
  if (o.within) {
    const until = Date.now() + o.within * 864e5;
    out = out.filter((r) => r.next !== null && r.next <= until);
  }
  const last = Infinity;
  const near = (a: number, b: number) => (a === b ? 0 : a - b); // Infinity minus itself isn't a number
  // Prices are in each business's own currency, so compare them in one.
  const worth = (r: Listing) => (r.from_cents === null ? last : convert(r.from_cents, r.currency, "USD", o.rates ?? {}) ?? last);
  const by = {
    near: (a: Listing, b: Listing) => near(a.km ?? last, b.km ?? last),
    price: (a: Listing, b: Listing) => near(worth(a), worth(b)),
    soonest: (a: Listing, b: Listing) => near(a.next ?? last, b.next ?? last),
    rating: () => 0,
  }[o.sort ?? "soonest"];
  out.sort((a, b) => (o.sort === "near" ? 0 : +(b.currency === home) - +(a.currency === home)) || by(a, b));
  const size = o.size ?? PAGE, from = ((o.page ?? 1) - 1) * size;
  return { list: out.slice(from, from + size), total: out.length, capped: rows.length === MAX_MATCHES };
}

export async function places(app: AppKey) {
  const rows = await q<{ city: string; area: string }>(
    `select b.city, b.area from businesses b join (select city, bool_or(country = $2) as home from businesses where status = 'live' group by city) c on c.city = b.city
     where b.app = $1 and b.status = 'live' group by b.city, b.area, c.home order by c.home desc, b.city, b.area`, [app, HOME.country]);
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.city, [...(out.get(r.city) ?? []), ...(r.area ? [r.area] : [])]);
  return [...out].map(([city, areas]) => ({ city, areas }));
}

export async function profile(app: AppKey, slug: string) {
  const biz = await one<Business>("select * from businesses where app = $1 and slug = $2", [app, slug]);
  if (!biz) return null;
  const [services, staff, hours, reviews, stats, photos] = await Promise.all([
    q<Service>("select * from services where business_id = $1 and active order by sort, name", [biz.id]),
    q<Staff>("select * from staff where business_id = $1 and active order by sort, name", [biz.id]),
    q<{ weekday: number; opens: number; closes: number }>(
      `select weekday, min(start_min)::int as opens, max(end_min)::int as closes from staff_hours h
       join staff s on s.id = h.staff_id where s.business_id = $1 and s.active group by weekday order by weekday`,
      [biz.id],
    ),
    q<Review & { service_name: string }>(
      `select r.*, b.service_name from reviews r join bookings b on b.id = r.booking_id
       where r.business_id = $1 and r.hidden_reason is null order by r.created_at desc limit 12`,
      [biz.id],
    ),
    one<{ rating: number | null; n: number }>("select avg(rating)::float as rating, count(*)::int as n from reviews where business_id = $1 and hidden_reason is null", [biz.id]),
    photosOf(biz.id),
  ]);
  return { biz, services, staff, hours, reviews, photos, rating: stats!.rating, count: stats!.n };
}

export type Photo = { id: string; width: number; height: number };
export const photosOf = (bizId: string) => q<Photo>("select id, width, height from photos where business_id = $1 order by sort, created_at", [bizId]);

export type BookingView = Booking & {
  app: AppKey; slug: string; business: string; address: string; area: string; city: string; country: string; timezone: string; business_phone: string;
  cancel_hours: number; staff_name: string; rhythm_weeks: number | null; reviewed: boolean; owner_id: string; customer_lang: string | null; owner_lang: string; owner_email: string;
};

const VIEW = `
  select k.*, b.app, b.slug, b.name as business, b.address, b.area, b.city, b.country, b.timezone, b.phone as business_phone, b.cancel_hours,
    b.owner_id, o.lang as owner_lang, o.email as owner_email, (select lang from users where id = k.customer_id) as customer_lang, s.name as staff_name, v.rhythm_weeks, exists (select 1 from reviews r where r.booking_id = k.id) as reviewed
  from bookings k join businesses b on b.id = k.business_id join users o on o.id = b.owner_id join staff s on s.id = k.staff_id join services v on v.id = k.service_id`;

export const bookingByRef = (ref: string) => one<BookingView>(`${VIEW} where k.ref = $1`, [ref]);
export const bookingsOf = (userId: string) => q<BookingView>(`${VIEW} where k.customer_id = $1 order by k.starts_at desc limit 200`, [userId]);
export const bookingsAt = (bizId: string, from: string, to: string) =>
  q<BookingView>(`${VIEW} where k.business_id = $1 and k.starts_at >= $2 and k.starts_at < $3 order by k.starts_at`, [bizId, from, to]);
export const pendingAt = (bizId: string) =>
  q<BookingView>(`${VIEW} where k.business_id = $1 and k.status = 'pending' and k.starts_at > now() order by k.starts_at`, [bizId]);

export const favouritesOf = (userId: string) =>
  q<Card>(`${CARD} join favourites f on f.business_id = b.id where f.user_id = $2 and b.status = 'live' order by f.created_at desc`, [null, userId]);
export const isFavourite = async (userId: string, bizId: string) =>
  !!(await one("select 1 from favourites where user_id = $1 and business_id = $2", [userId, bizId]));
export const businessesOf = (userId: string) =>
  q<Business>("select b.* from businesses b where b.owner_id = $1 or exists (select 1 from members m where m.business_id = b.id and m.user_id = $1) order by b.created_at", [userId]);
