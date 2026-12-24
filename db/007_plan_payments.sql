-- A paid plan runs until this moment, then the business is back on Solo. Empty means it has no end.
alter table businesses add column plan_until timestamptz;
alter table businesses add column plan_warned timestamptz; -- the end date the owner was last emailed about

-- An owner sends the money by hand and tells us the transaction ID. An admin finds it in the wallet and confirms.
create table plan_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  plan text not null,
  months integer not null check (months between 1 and 12),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'PKR',
  reference text not null,
  sender text not null, -- the number the money came from
  state text not null default 'waiting' check (state in ('waiting', 'confirmed', 'refused')),
  why text not null default '',
  paid_by uuid references users on delete set null,
  decided_by uuid references users on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
-- One transaction pays once, whoever sends it in. A refused one can be corrected and sent again.
create unique index plan_payments_reference on plan_payments (reference) where state <> 'refused';
create unique index plan_payments_one_open on plan_payments (business_id) where state = 'waiting';
create index plan_payments_business on plan_payments (business_id, created_at desc);
