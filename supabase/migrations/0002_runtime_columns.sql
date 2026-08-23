-- v0.9 — calisma zamani icin ek kolonlar
alter table projects
  add column if not exists lock_token uuid,
  add column if not exists lock_expires timestamptz;

alter table tasks
  add column if not exists analysis text;

create index if not exists idx_plans_task on plans(task_id);
