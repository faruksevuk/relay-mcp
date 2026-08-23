-- Relay v0.8 — Supabase/Postgres semasi (tek sahibi, coklu kullanici sonraki faz)
-- Calistirilma yeri: Supabase SQL Editor veya supabase db push

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  repo_path text not null default '',
  portal_slug text unique,
  portal_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  body text not null default '',
  source text not null default 'manual',      -- manual | widget | whatsapp | jira | portal
  status text not null default 'new',          -- new | planned | done | archived
  analysis text,                               -- AI yorum onbellegi (gorsel/pdf okuma sonucu)
  attachments jsonb not null default '[]',     -- [{id,name,mime,size}] (bytes diskte/S3'te)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tasks_project on tasks(project_id, status);

create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  title text not null,
  summary text not null default '',
  sections jsonb not null,                     -- [{title, body}]
  affected_files text[] not null default '{}',
  supersedes_plan_id uuid references plans(id),
  merged_task_ids text[] not null default '{}',
  status text not null default 'draft',
  rejection_reason text,
  result jsonb,                                -- {outcome, summary, changedFiles[], testsRun[]}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_plans_project_status on plans(project_id, status);

create table if not exists audit (
  id bigserial primary key,
  ts timestamptz not null default now(),
  actor text not null,                         -- human | agent | system
  action text not null,                        -- task.created | plan.approved | ...
  entity text not null,                        -- project | task | plan
  entity_id text,
  summary text not null
);
create index if not exists idx_audit_ts on audit(ts desc);

-- Not: auth.users + owner_id sutunlari cok-kullanici fazinda eklenecek.
-- RLS su asama kapali (servis anahtari ile erisim); canliya cikista acilacak.
