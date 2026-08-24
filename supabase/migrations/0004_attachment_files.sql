-- Relay v0.10 — ek icerigi DB'de saklama (serverless FS bagimsizligi)
-- tasks.attachments jsonb meta kalir; baytlar bu tabloda.

create table if not exists attachment_files (
  id uuid primary key,
  task_id uuid not null references tasks(id) on delete cascade,
  name text not null,
  mime text not null default 'application/octet-stream',
  bytes bytea not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_attachment_files_task on attachment_files(task_id);
