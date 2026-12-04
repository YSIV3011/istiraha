-- Scheduler (tick Edge Function, every 30 minutes): one monthly-report push per month.
-- Only the service role (the tick function) reads or writes it.

create table public.report_pushes (
  month text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  pushed_at timestamptz not null default now()
);

alter table public.report_pushes enable row level security;
revoke all on public.report_pushes from anon, authenticated;
