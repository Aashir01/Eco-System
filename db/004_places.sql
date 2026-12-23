alter table businesses add column area text not null default '';
alter table businesses add column lat double precision;
alter table businesses add column lng double precision;
alter table businesses add column audience text not null default 'everyone' check (audience in ('everyone', 'women', 'men'));
create index businesses_place on businesses (app, status, city, area);

-- Optional, and set by the business. Customers use it to ask for a woman.
alter table staff add column gender text check (gender in ('woman', 'man'));

create table photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  sort integer not null default 0,
  width integer not null,
  height integer not null,
  large bytea not null,
  small bytea not null,
  created_at timestamptz not null default now()
);
create index photos_business on photos (business_id, sort);
