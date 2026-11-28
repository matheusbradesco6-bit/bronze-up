-- Persist each clinic revenue goal in Supabase for use across devices.
create table if not exists public.clinic_finance_monthly_goals (
  month text primary key
    check (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  monthly_goal numeric(14, 2) not null check (monthly_goal >= 0),
  updated_at timestamptz not null default now()
);

alter table public.clinic_finance_monthly_goals enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'clinic_finance_monthly_goals'
      and policyname = 'allow all'
  ) then
    create policy "allow all"
      on public.clinic_finance_monthly_goals
      for all
      using (true)
      with check (true);
  end if;
end;
$$;
