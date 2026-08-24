-- Relay v0.9 — api_keys tablosu, owner_id ve RLS politikalari

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null default 'anahtar',
  key text not null unique,
  owner_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_api_keys_key on api_keys(key);

alter table projects
  add column if not exists owner_id uuid references auth.users(id) on delete set null,
  add column if not exists portal_welcome text;

alter table tasks
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

alter table plans
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

-- Row Level Security (RLS)
alter table projects enable row level security;
alter table tasks enable row level security;
alter table plans enable row level security;
alter table audit enable row level security;
alter table api_keys enable row level security;

-- Authenticated kullanicilar kendi verilerine (veya tek-sahip kayitlarina) tam erisir
drop policy if exists "Authenticated users have full access to projects" on projects;
create policy "Authenticated users have full access to projects" on projects
  for all to authenticated
  using (owner_id = auth.uid() or owner_id is null)
  with check (owner_id = auth.uid() or owner_id is null);

drop policy if exists "Authenticated users have full access to tasks" on tasks;
create policy "Authenticated users have full access to tasks" on tasks
  for all to authenticated
  using (owner_id = auth.uid() or owner_id is null)
  with check (owner_id = auth.uid() or owner_id is null);

drop policy if exists "Authenticated users have full access to plans" on plans;
create policy "Authenticated users have full access to plans" on plans
  for all to authenticated
  using (owner_id = auth.uid() or owner_id is null)
  with check (owner_id = auth.uid() or owner_id is null);

drop policy if exists "Authenticated users have full access to audit" on audit;
create policy "Authenticated users have full access to audit" on audit
  for all to authenticated
  using (true)
  with check (true);

drop policy if exists "Authenticated users have full access to api_keys" on api_keys;
create policy "Authenticated users have full access to api_keys" on api_keys
  for all to authenticated
  using (owner_id = auth.uid() or owner_id is null)
  with check (owner_id = auth.uid() or owner_id is null);

-- Anonim erisim (Musteri feedback portali)
drop policy if exists "Anon can view public portal metadata" on projects;
create policy "Anon can view public portal metadata" on projects
  for select to anon
  using (portal_enabled = true);

drop policy if exists "Anon can submit portal tasks" on tasks;
create policy "Anon can submit portal tasks" on tasks
  for insert to anon
  with check (source = 'portal');
