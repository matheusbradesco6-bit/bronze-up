create table if not exists public.portal_packages (
  id text primary key,
  name text not null check (char_length(trim(name)) between 1 and 120),
  price_cents integer not null check (price_cents between 0 and 99999999),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 100),
  created_at timestamptz not null default now()
);

alter table public.portal_packages enable row level security;
revoke all on public.portal_packages from anon, authenticated;
