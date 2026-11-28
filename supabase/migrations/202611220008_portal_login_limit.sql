create table if not exists public.portal_login_limit (
  id integer primary key check (id = 1),
  window_started_at timestamptz not null,
  attempts integer not null check (attempts between 1 and 6)
);

alter table public.portal_login_limit enable row level security;
revoke all on public.portal_login_limit from anon, authenticated;
