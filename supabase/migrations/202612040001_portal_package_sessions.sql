alter table public.portal_appointments
  add column package_session jsonb;

alter table public.portal_appointments
  add constraint portal_appointments_package_session_object
  check (package_session is null or jsonb_typeof(package_session) = 'object');

create index portal_appointments_package_client_idx
  on public.portal_appointments (client_id)
  where package_session is not null;
