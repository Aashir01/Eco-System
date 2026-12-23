import "server-only";
import type { AppKey } from "./apps";
import { convert, HOME, type Rates } from "./currency";
import { nextFree } from "./booking";
import { db, one, q } from "./db";
import type { Booking, Business, Card, Review, Service, Staff } from "./types";

const CARD = `
  select b.id, b.slug, b.app, b.name, b.tagline, b.city, b.address, b.currency, b.timezone,
    r.rating::float as rating, coalesce(r.n, 0)::int as reviews,
    v.from_cents::int as from_cents, coalesce(v.names, '[]'::jsonb) as service_names
  from businesses b
  left join lateral (select avg(rating) as rating, count(*) as n from reviews where business_id = b.id) r on true
  left join lateral (
    select min(price_cents) filter (where price_cents > 0) as from_cents, jsonb_agg(name order by sort) as names
    from services where business_id = b.id and active and ($1::text is null or category = $1)
  ) v on true`;

export type Listing = Card & { timezone: string; next: number | null };
export type Sort = "soonest" | "rating" | "price";
export const SEARCH_LIMIT = 60;

export async function search(o: { app: AppKey; category?: string; city?: string; text?: string; within?: number; sort?: Sort; limit?: number; rates?: Rates }): Promise<Listing[]> {
  const rows = await q<Card & { timezone: string }>(
    `${CARD}
     where b.status = 'live' and b.app = $2
       and ($1::text is null or v.names is not null)
       and ($3::text is null or b.city = $3)
       and ($4::text is null or b.name ilike $4 or b.tagline ilike $4 or b.address ilike $4
         or exists (select 1 from services s where s.business_id = b.id and s.active and s.name ilike $4)
         or exists (select 1 from staff s where s.business_id = b.id and s.active and s.name ilike $4))
     order by coalesce(r.rating, 0) desc, coalesce(r.n, 0) desc, b.name limit ${SEARCH_LIMIT}`,
    [o.category ?? null, o.app, o.city ?? null, o.text ? `%${o.text.replace(/[\\%_]/g, "\\$&")}%` : null],
  );
  const next = await nextFree(await db(), rows.map((r) => r.id), o.category);
  let out = rows.map((r) => ({ ...r, next: next.get(r.id) ?? null }));
  if (o.within) {
    const until = Date.now() + o.within * 864e5;
    out = out.filter((r) => r.next !== null && r.next <= until);
  }
  const last = Infinity;
  // Prices are in each business's own currency, so compare them in one.
  const worth = (r: Listing) => (r.from_cents === null ? last : convert(r.from_cents, r.currency, "USD", o.rates ?? {}) ?? last);
  if (o.sort === "price") out.sort((a, b) => worth(a) - worth(b) || 0);
  else if (o.sort !== "rating") out.sort((a, b) => (a.next ?? last) - (b.next ?? last));
  return out.slice(0, o.limit ?? SEARCH_LIMIT);
}

export const cities = async (app: AppKey) =>
  (await q<{ city: string }>("select city from businesses where app = $1 and status = 'live' group by city order by bool_or(country = $2) desc, city", [app, HOME.country])).map((r) => r.city);

export async function profile(app: AppKey, slug: string) {
  const biz = await one<Business>("select * from businesses where app = $1 and slug = $2", [app, slug]);
  if (!biz) return null;
  const [services, staff, hours, reviews, stats] = await Promise.all([
    q<Service>("select * from services where business_id = $1 and active order by sort, name", [biz.id]),
    q<Staff>("select * from staff where business_id = $1 and active order by sort, name", [biz.id]),
    q<{ weekday: number; opens: number; closes: number }>(
      `select weekday, min(start_min)::int as opens, max(end_min)::int as closes from staff_hours h
       join staff s on s.id = h.staff_id where s.business_id = $1 and s.active group by weekday order by weekday`,
      [biz.id],
    ),
    q<Review & { service_name: string }>(
      `select r.*, b.service_name from reviews r join bookings b on b.id = r.booking_id
       where r.business_id = $1 order by r.created_at desc limit 12`,
      [biz.id],
    ),
    one<{ rating: number | null; n: number }>("select avg(rating)::float as rating, count(*)::int as n from reviews where business_id = $1", [biz.id]),
  ]);
  return { biz, services, staff, hours, reviews, rating: stats!.rating, count: stats!.n };
}

export type BookingView = Booking & {
  app: AppKey; slug: string; business: string; address: string; city: string; timezone: string; business_phone: string;
  cancel_hours: number; staff_name: string; rhythm_weeks: number | null; reviewed: boolean; owner_id: string;
};

const VIEW = `
  select k.*, b.app, b.slug, b.name as business, b.address, b.city, b.timezone, b.phone as business_phone, b.cancel_hours,
    b.owner_id, s.name as staff_name, v.rhythm_weeks, exists (select 1 from reviews r where r.booking_id = k.id) as reviewed
  from bookings k join businesses b on b.id = k.business_id join staff s on s.id = k.staff_id join services v on v.id = k.service_id`;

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
  q<Business>("select * from businesses where owner_id = $1 order by created_at", [userId]);
