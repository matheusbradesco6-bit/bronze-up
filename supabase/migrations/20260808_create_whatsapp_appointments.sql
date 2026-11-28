create table if not exists public.whatsapp_appointments (
  id text primary key,
  customer_name text not null,
  customer_phone text not null,
  service text not null,
  appointment_date date not null,
  appointment_time time not null,
  google_calendar_event_id text,
  status text not null check (status in ('confirmed')),
  created_at timestamptz not null default now(),
  unique (appointment_date, appointment_time)
);

create index if not exists whatsapp_appointments_date_time_idx
  on public.whatsapp_appointments (appointment_date, appointment_time);