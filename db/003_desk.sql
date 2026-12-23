-- People who help run a business without owning it. They see the diary, not the money or the settings.
create table members (
  business_id uuid not null references businesses on delete cascade,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index members_user on members (user_id);

create table invites (
  token_hash text primary key,
  business_id uuid not null references businesses on delete cascade,
  email text not null,
  expires_at timestamptz not null
);
create index invites_business on invites (business_id);

-- Hidden reviews stay on record with the reason, and stop counting towards the rating.
alter table reviews add column hidden_reason text;
-- A business can report a review to the platform admin, who decides.
alter table reviews add column reported text;
