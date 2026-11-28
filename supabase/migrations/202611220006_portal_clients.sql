create table public.portal_clients (
  id text primary key,
  code bigint generated always as identity unique,
  name text not null check (char_length(trim(name)) between 1 and 120),
  phone text not null default '' check (char_length(phone) <= 40),
  phone_key text generated always as (nullif(regexp_replace(phone, '[^0-9]', '', 'g'), '')) stored,
  email text not null default '' check (char_length(email) <= 254),
  birth_date date,
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);

create unique index portal_clients_phone_key_idx on public.portal_clients (phone_key) where phone_key is not null;
alter table public.portal_clients enable row level security;
revoke all on public.portal_clients from anon, authenticated;

alter table public.portal_appointments
  add column client_id text references public.portal_clients(id) on delete restrict;
create index portal_appointments_client_id_idx on public.portal_appointments (client_id);
