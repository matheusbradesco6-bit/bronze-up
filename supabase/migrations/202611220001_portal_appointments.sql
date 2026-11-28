create table if not exists public.portal_appointments (
  id text primary key,
  customer_name text not null check (char_length(trim(customer_name)) between 1 and 120),
  customer_phone text not null default '',
  customer_email text not null default '',
  notes text not null default '',
  appointment_date date not null,
  appointment_time time not null,
  duration_minutes integer not null check (duration_minutes between 15 and 120 and duration_minutes % 15 = 0),
  services jsonb not null check (jsonb_typeof(services) = 'array' and jsonb_array_length(services) > 0),
  created_at timestamptz not null default now()
);

create index if not exists portal_appointments_date_idx on public.portal_appointments (appointment_date, appointment_time);
alter table public.portal_appointments enable row level security;
revoke all on public.portal_appointments from anon, authenticated;
