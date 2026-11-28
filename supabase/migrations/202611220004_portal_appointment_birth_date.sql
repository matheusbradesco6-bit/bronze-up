alter table public.portal_appointments
  add column if not exists customer_birth_date date;
