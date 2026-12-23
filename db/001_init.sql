create extension if not exists btree_gist;

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null,
  phone text not null default '',
  password_hash text not null,
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));

-- Only a SHA-256 of the cookie value is stored, so a leaked table can't be replayed.
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index sessions_user on sessions (user_id);

create table password_resets (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);

create table attempts (
  key text not null,
  at timestamptz not null default now()
);
create index attempts_key on attempts (key, at);

create table businesses (
  id uuid primary key default gen_random_uuid(),
  app text not null,
  slug text not null unique,
  name text not null,
  owner_id uuid not null references users on delete restrict,
  tagline text not null default '',
  about text not null default '',
  city text not null,
  country text not null,
  address text not null,
  timezone text not null,
  currency text not null,
  phone text not null default '',
  licence text not null default '',
  status text not null default 'pending' check (status in ('pending', 'live', 'suspended')),
  plan text not null default 'solo',
  auto_confirm boolean not null default true,
  cancel_hours int not null default 24 check (cancel_hours between 0 and 336),
  lead_minutes int not null default 120 check (lead_minutes between 0 and 20160),
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index businesses_app on businesses (app, status, city);
create index businesses_owner on businesses (owner_id);

create table staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  name text not null,
  title text not null default '',
  bio text not null default '',
  active boolean not null default true,
  sort int not null default 0
);
create index staff_business on staff (business_id);

create table services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  category text not null,
  name text not null,
  description text not null default '',
  duration_min int not null check (duration_min between 5 and 600),
  buffer_min int not null default 0 check (buffer_min between 0 and 180),
  price_cents int not null check (price_cents >= 0),
  rhythm_weeks int check (rhythm_weeks between 1 and 260),
  active boolean not null default true,
  sort int not null default 0
);
create index services_business on services (business_id);
create index services_category on services (category);

create table staff_services (
  staff_id uuid not null references staff on delete cascade,
  service_id uuid not null references services on delete cascade,
  primary key (staff_id, service_id)
);

-- Minutes from local midnight in the business's time zone. weekday: 1 Monday to 7 Sunday.
-- Two rows for one weekday make a split shift.
create table staff_hours (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff on delete cascade,
  weekday int not null check (weekday between 1 and 7),
  start_min int not null check (start_min between 0 and 1439),
  end_min int not null check (end_min between 1 and 1440),
  check (end_min > start_min)
);
create index staff_hours_staff on staff_hours (staff_id);

create table time_off (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references staff on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '',
  check (ends_at > starts_at)
);
create index time_off_staff on time_off (staff_id, starts_at);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  business_id uuid not null references businesses on delete restrict,
  service_id uuid not null references services on delete restrict,
  staff_id uuid not null references staff on delete restrict,
  customer_id uuid references users on delete set null,
  customer_name text not null,
  customer_email text not null default '',
  customer_phone text not null default '',
  service_name text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  busy_until timestamptz not null,
  price_cents int not null,
  currency text not null,
  status text not null default 'confirmed'
    check (status in ('pending', 'confirmed', 'completed', 'cancelled', 'declined', 'no_show')),
  source text not null default 'online' check (source in ('online', 'desk')),
  note text not null default '',
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and busy_until >= ends_at),
  -- The database itself refuses two live bookings for one person at one time,
  -- however many requests race for the slot.
  constraint bookings_no_overlap exclude using gist (
    staff_id with =,
    tstzrange(starts_at, busy_until) with &&
  ) where (status in ('pending', 'confirmed', 'completed'))
);
create index bookings_business on bookings (business_id, starts_at);
create index bookings_customer on bookings (customer_id, starts_at);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references bookings on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  customer_id uuid references users on delete set null,
  author text not null,
  rating int not null check (rating between 1 and 5),
  body text not null default '',
  reply text not null default '',
  created_at timestamptz not null default now()
);
create index reviews_business on reviews (business_id, created_at desc);

create table favourites (
  user_id uuid not null references users on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, business_id)
);

create table outbox (
  id uuid primary key default gen_random_uuid(),
  recipient text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  error text
);
create index outbox_unsent on outbox (created_at) where sent_at is null;
