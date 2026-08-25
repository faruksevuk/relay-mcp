-- Relay v0.12 — OAuth 2.1 authorization server deposu
-- Access tokenlar JWT (stateless); burada yalnızca kodlar ve refresh zincirleri yaşar.

create table if not exists oauth_clients (
  client_id text primary key,
  client_name text not null,
  redirect_uris jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists oauth_codes (
  code text primary key,
  client_id text not null references oauth_clients(client_id) on delete cascade,
  account_id uuid not null,
  redirect_uri text not null,
  code_challenge text not null,
  expires_at timestamptz not null
);

create table if not exists oauth_tokens (
  refresh_hash text primary key,
  account_id uuid not null,
  client_id text not null references oauth_clients(client_id) on delete cascade,
  family_id uuid not null,
  revoked boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_oauth_tokens_family on oauth_tokens(family_id);
