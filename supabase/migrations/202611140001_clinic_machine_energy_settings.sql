create table if not exists public.clinic_machine_energy_settings (
  machine_code text primary key
    check (machine_code in ('horizontal_sunray', 'vertical_fiorini')),
  power_watts numeric(12, 2) not null check (power_watts > 0),
  price_per_kwh numeric(12, 6) not null check (price_per_kwh >= 0),
  updated_at timestamptz not null default now()
);

alter table public.clinic_machine_energy_settings enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'clinic_machine_energy_settings'
      and policyname = 'allow all'
  ) then
    create policy "allow all"
      on public.clinic_machine_energy_settings
      for all
      using (true)
      with check (true);
  end if;
end;
$$;
