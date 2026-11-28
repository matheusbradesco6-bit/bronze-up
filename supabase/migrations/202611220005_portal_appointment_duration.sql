alter table public.portal_appointments
  drop constraint if exists portal_appointments_duration_minutes_check;

alter table public.portal_appointments
  add constraint portal_appointments_duration_minutes_check
  check (duration_minutes between 1 and 1440);
