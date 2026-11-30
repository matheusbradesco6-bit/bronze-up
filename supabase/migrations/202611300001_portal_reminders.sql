create table if not exists public.portal_reminders (
  reminder_date date primary key,
  content text not null check (char_length(content) <= 5000),
  version integer not null default 1 check (version > 0)
);

alter table public.portal_reminders enable row level security;
revoke all on public.portal_reminders from anon, authenticated;
