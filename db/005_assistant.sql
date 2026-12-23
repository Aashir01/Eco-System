-- Finds words in documents even when they're misspelled.
create extension if not exists pg_trgm;

alter table businesses add column ask_public boolean not null default false;

create table documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  title text not null,
  body text not null,
  public boolean not null default false, -- may be used to answer customers
  updated_at timestamptz not null default now()
);
create index documents_business on documents (business_id, title);

create table passages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents on delete cascade,
  business_id uuid not null references businesses on delete cascade,
  n integer not null,
  text text not null,
  words tsvector not null
);
create index passages_business on passages (business_id);
create index passages_words on passages using gin (words);

-- user_id is empty when a customer is asking on the public page.
create table chats (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references businesses on delete cascade,
  user_id uuid references users on delete cascade,
  kind text not null check (kind in ('desk', 'public')),
  title text not null,
  version text not null, -- of the instructions and tools it started with
  questions integer not null default 0,
  busy_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chats_user on chats (business_id, user_id, updated_at desc);

-- Only ever added to. The model checks that its earlier turns come back unchanged.
create table chat_messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references chats on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content jsonb not null,
  created_at timestamptz not null default now()
);
create index chat_messages_chat on chat_messages (chat_id, id);

-- Everything the assistant asked to do. Changes wait as 'pending' until a person presses Confirm.
create table chat_calls (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references chats on delete cascade,
  tool_use_id text not null,
  tool text not null,
  input jsonb not null,
  summary text,
  state text not null check (state in ('pending', 'running', 'done', 'failed', 'declined')),
  result jsonb,
  decided_by uuid references users on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (chat_id, tool_use_id)
);

create table assistant_usage (
  business_id uuid not null references businesses on delete cascade,
  month date not null,
  kind text not null check (kind in ('desk', 'public')),
  questions integer not null default 0,
  input_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  primary key (business_id, month, kind)
);
