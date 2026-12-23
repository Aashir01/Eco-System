-- The language someone reads the app in. Their emails use it too.
alter table users add column lang text not null default 'en';

-- Walk-ins. The owner switches them on, and the desk can stop taking more for the rest of a day.
alter table businesses add column walkins boolean not null default false;
alter table businesses add column walkins_paused_on date;

create table tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  day date not null, -- in the business's own time zone
  number integer not null,
  service_id uuid not null references services on delete restrict,
  staff_id uuid references staff on delete set null, -- who they asked for
  women boolean not null default false, -- they asked for a woman
  customer_id uuid references users on delete set null,
  name text not null,
  phone text not null default '',
  source text not null check (source in ('online', 'desk')),
  state text not null default 'waiting' check (state in ('waiting', 'serving', 'done', 'missed', 'left')),
  served_by uuid references staff on delete set null,
  booking_id uuid references bookings on delete set null,
  created_at timestamptz not null default now(),
  called_at timestamptz,
  finished_at timestamptz,
  unique (business_id, day, number)
);
create index tokens_open on tokens (business_id, day, state);
-- One person can't serve two tokens at once, however many screens the desk has open.
create unique index tokens_one_each on tokens (served_by, day) where state = 'serving';

-- A finished walk-in becomes a visit, so it counts in reports and can be reviewed. It records what already happened,
-- which may have overlapped an appointment that ran late, so the rule against double booking leaves it alone.
alter table bookings drop constraint bookings_source_check;
alter table bookings add constraint bookings_source_check check (source in ('online', 'desk', 'walkin'));
alter table bookings drop constraint bookings_no_overlap;
alter table bookings add constraint bookings_no_overlap exclude using gist (
  staff_id with =,
  tstzrange(starts_at, busy_until) with &&
) where (status in ('pending', 'confirmed', 'completed') and source <> 'walkin');
