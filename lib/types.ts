import type { AppKey } from "./apps";

export type User = { id: string; email: string; name: string; phone: string; role: "member" | "admin" };

export type Business = {
  id: string; app: AppKey; slug: string; name: string; owner_id: string; tagline: string; about: string;
  city: string; country: string; address: string; timezone: string; currency: string; phone: string;
  licence: string; status: "pending" | "live" | "suspended"; plan: string; auto_confirm: boolean;
  cancel_hours: number; lead_minutes: number; is_demo: boolean; created_at: Date;
  area: string; lat: number | null; lng: number | null; audience: Audience;
  ask_public: boolean; // customers may ask the assistant on the public page
  walkins: boolean; // people can take a token and wait
  plan_until: Date | null; // when a paid plan runs out
};

/** Who a place is for. Some salons and spas only take women, some barbers only men. */
export type Audience = "everyone" | "women" | "men";

export type Staff = { id: string; business_id: string; name: string; title: string; bio: string; active: boolean; sort: number; gender: "woman" | "man" | null };

export type Service = {
  id: string; business_id: string; category: string; name: string; description: string; duration_min: number;
  buffer_min: number; price_cents: number; rhythm_weeks: number | null; active: boolean; sort: number;
};

export type Status = "pending" | "confirmed" | "completed" | "cancelled" | "declined" | "no_show";

export type Booking = {
  id: string; ref: string; business_id: string; service_id: string; staff_id: string; customer_id: string | null;
  customer_name: string; customer_email: string; customer_phone: string; service_name: string; starts_at: Date;
  ends_at: Date; busy_until: Date; price_cents: number; currency: string; status: Status; source: "online" | "desk" | "walkin";
  note: string; created_at: Date;
};

export type Review = {
  id: string; booking_id: string; business_id: string; author: string; rating: number; body: string; reply: string; hidden_reason: string | null; reported: string | null; created_at: Date;
};

export type Card = {
  id: string; slug: string; app: AppKey; name: string; tagline: string; city: string; area: string; address: string; currency: string; audience: Audience; walkins: boolean; cover: string | null;
  rating: number | null; reviews: number; from_cents: number | null; service_names: string[];
};
