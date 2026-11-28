create table if not exists public.portal_services (
  id text primary key,
  name text not null check (char_length(trim(name)) between 1 and 120),
  price_cents integer check (price_cents between 0 and 99999999),
  duration_minutes integer not null check (duration_minutes between 15 and 765 and duration_minutes % 15 = 0),
  created_at timestamptz not null default now()
);

alter table public.portal_services enable row level security;
revoke all on public.portal_services from anon, authenticated;
