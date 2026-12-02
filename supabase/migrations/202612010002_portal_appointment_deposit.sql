alter table public.portal_appointments
  add column deposit_cents integer
  check (deposit_cents is null or (deposit_cents between 1000 and 10000 and deposit_cents % 1000 = 0));
