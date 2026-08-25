-- Relay v0.11 — cihaz-akisi login handshake (Faz A)
-- Akis: ajan auth_login -> kullanici /#/connect/<code> onaylar -> ajan auth_poll ile PAT alir.

create table if not exists auth_handshakes (
  code text primary key,
  status text not null default 'pending',      -- pending | completed | consumed
  account_id uuid,                              -- onaylayan Supabase kullanicisi
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  consumed_at timestamptz
);
create index if not exists idx_auth_handshakes_created on auth_handshakes(created_at desc);
