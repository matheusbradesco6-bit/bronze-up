alter table public.portal_appointments
  add column companion_client_id text references public.portal_clients(id) on delete restrict,
  add constraint portal_appointments_distinct_clients check (companion_client_id is null or client_id is null or companion_client_id <> client_id);

create index portal_appointments_companion_client_id_idx
  on public.portal_appointments (companion_client_id);
