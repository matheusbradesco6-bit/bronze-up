-- Persist annual and seasonal financial goals without changing transactions.
create table if not exists public.clinic_finance_year_plans (
  year integer primary key check (year between 2000 and 2100),
  annual_goal numeric(14, 2) not null check (annual_goal >= 0),
  monthly_plans jsonb not null
    check (
      case
        when jsonb_typeof(monthly_plans) = 'array'
          then jsonb_array_length(monthly_plans) = 12
        else false
      end
    ),
  updated_at timestamptz not null default now()
);

alter table public.clinic_finance_year_plans enable row level security;

do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'clinic_finance_year_plans'
      and policyname = 'allow all'
  ) then
    create policy "allow all"
      on public.clinic_finance_year_plans
      for all
      using (true)
      with check (true);
  end if;
end;
$$;
