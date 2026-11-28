-- Additive clinic finance schema. Existing transaction values and categories
-- are intentionally left untouched; legacy rows keep nullable metadata.

create table if not exists public.clinic_finance_categories (
  id bigint generated always as identity primary key,
  name text not null unique,
  transaction_kind text not null default 'both'
    check (transaction_kind in ('income', 'expense', 'both')),
  expense_nature text not null default 'unknown'
    check (expense_nature in ('fixed', 'variable', 'unknown')),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.clinic_finance_catalog (
  id bigint generated always as identity primary key,
  name text not null,
  item_type text not null check (item_type in ('service', 'product')),
  machine_code text not null default 'shared'
    check (machine_code in ('horizontal_sunray', 'vertical_fiorini', 'shared')),
  category_name text not null,
  is_active boolean not null default false,
  regulatory_status text not null default 'pending_review'
    check (regulatory_status in ('pending_review', 'approved', 'restricted')),
  unit_cost numeric(12, 2)
    check (unit_cost is null or unit_cost >= 0),
  created_at timestamptz not null default now(),
  check (not is_active or regulatory_status = 'approved'),
  unique (name, machine_code)
);

create table if not exists public.clinic_finance_price_versions (
  id bigint generated always as identity primary key,
  catalog_id bigint not null
    references public.clinic_finance_catalog(id) on delete restrict,
  amount numeric(12, 2) not null check (amount >= 0),
  valid_from date not null,
  created_at timestamptz not null default now(),
  unique (catalog_id, valid_from)
);

create table if not exists public.clinic_finance_goals (
  id integer primary key check (id = 1),
  daily_goal numeric(12, 2) not null default 1000 check (daily_goal >= 0),
  monthly_goal numeric(12, 2) not null default 20000 check (monthly_goal >= 0),
  updated_at timestamptz not null default now()
);

alter table public.clinic_transactions
  add column if not exists finance_category_id bigint
    references public.clinic_finance_categories(id) on delete restrict,
  add column if not exists finance_catalog_id bigint
    references public.clinic_finance_catalog(id) on delete restrict,
  add column if not exists price_version_id bigint
    references public.clinic_finance_price_versions(id) on delete restrict,
  add column if not exists unit_cost_snapshot numeric(12, 2)
    check (unit_cost_snapshot is null or unit_cost_snapshot >= 0),
  add column if not exists machine_code text
    check (machine_code in ('horizontal_sunray', 'vertical_fiorini', 'shared')),
  add column if not exists payment_method text,
  add column if not exists payment_status text
    check (payment_status in ('pending', 'paid', 'partial', 'overdue')),
  add column if not exists transaction_status text
    check (transaction_status in ('confirmed', 'canceled', 'missed')),
  add column if not exists manual_price_override boolean,
  add column if not exists price_override_note text,
  add column if not exists notes text;

alter table public.clinic_transactions
  add column if not exists juros text;

create table if not exists public.clinic_finance_transaction_audit (
  id bigint generated always as identity primary key,
  transaction_id bigint not null,
  operation text not null check (operation in ('insert', 'update', 'delete')),
  changed_at timestamptz not null default now(),
  before_record jsonb,
  after_record jsonb
);

create or replace function public.audit_clinic_finance_transaction()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.clinic_finance_transaction_audit
      (transaction_id, operation, after_record)
    values (new.id, 'insert', to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.clinic_finance_transaction_audit
      (transaction_id, operation, before_record, after_record)
    values (new.id, 'update', to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.clinic_finance_transaction_audit
      (transaction_id, operation, before_record)
    values (old.id, 'delete', to_jsonb(old));
    return old;
  end if;
end;
$$;

drop trigger if exists clinic_finance_transaction_audit_trigger
  on public.clinic_transactions;
create trigger clinic_finance_transaction_audit_trigger
after insert or delete
or update of date, category, type, value, discount, juros,
  finance_category_id, finance_catalog_id, price_version_id,
  unit_cost_snapshot, payment_method, payment_status,
  transaction_status, manual_price_override
on public.clinic_transactions
for each row execute function public.audit_clinic_finance_transaction();

create or replace function public.prevent_clinic_price_version_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Price versions cannot be changed or deleted; add a new version instead.';
end;
$$;

drop trigger if exists clinic_finance_price_versions_immutable
  on public.clinic_finance_price_versions;
create trigger clinic_finance_price_versions_immutable
before update or delete on public.clinic_finance_price_versions
for each row execute function public.prevent_clinic_price_version_mutation();

insert into public.clinic_finance_categories (name, transaction_kind, sort_order)
values
  ('Atendimentos', 'income', 0),
  ('Produtos', 'both', 1),
  ('Funcionária', 'expense', 2),
  ('Aluguel', 'expense', 3),
  ('Luz', 'expense', 4),
  ('Energia elétrica', 'expense', 5),
  ('Água', 'expense', 6),
  ('Internet', 'expense', 7),
  ('Marketing', 'expense', 8),
  ('Impostos', 'expense', 9),
  ('Produtos e materiais', 'expense', 10),
  ('Gastos diversos', 'expense', 11),
  ('Outras despesas', 'expense', 12),
  ('Outros', 'both', 13),
  ('UP BASIC', 'income', 14),
  ('UP NEON', 'income', 15),
  ('UP PHOTON', 'income', 16),
  ('UP GOLD', 'income', 17),
  ('Banho de Lua', 'income', 18),
  ('Lingeries', 'income', 19)
on conflict (name) do nothing;

do $$
begin
  if to_regclass('public.categories') is not null then
    execute $copy_categories$
      insert into public.clinic_finance_categories (name, transaction_kind)
      select distinct trim(name), 'both'
      from public.categories
      where name is not null and trim(name) <> ''
      on conflict (name) do nothing
    $copy_categories$;
  end if;
end;
$$;

insert into public.clinic_finance_catalog
  (name, item_type, machine_code, category_name, is_active, regulatory_status)
values
  ('UP BASIC', 'service', 'horizontal_sunray', 'UP BASIC', false, 'pending_review'),
  ('UP NEON', 'service', 'horizontal_sunray', 'UP NEON', false, 'pending_review'),
  ('UP PHOTON', 'service', 'horizontal_sunray', 'UP PHOTON', false, 'pending_review'),
  ('UP GOLD', 'service', 'horizontal_sunray', 'UP GOLD', false, 'pending_review'),
  ('UP BASIC', 'service', 'vertical_fiorini', 'UP BASIC', false, 'pending_review'),
  ('UP NEON', 'service', 'vertical_fiorini', 'UP NEON', false, 'pending_review'),
  ('UP PHOTON', 'service', 'vertical_fiorini', 'UP PHOTON', false, 'pending_review'),
  ('UP GOLD', 'service', 'vertical_fiorini', 'UP GOLD', false, 'pending_review'),
  ('Banho de Lua', 'service', 'shared', 'Banho de Lua', false, 'pending_review'),
  ('Toalha higienizada', 'product', 'shared', 'Produtos', false, 'pending_review')
on conflict (name, machine_code) do nothing;

insert into public.clinic_finance_price_versions (catalog_id, amount, valid_from)
select catalog.id, prices.amount, date '2026-11-07'
from (values
  ('UP BASIC', 'horizontal_sunray', 100.00::numeric),
  ('UP NEON', 'horizontal_sunray', 120.00::numeric),
  ('UP PHOTON', 'horizontal_sunray', 140.00::numeric),
  ('UP GOLD', 'horizontal_sunray', 190.00::numeric),
  ('UP BASIC', 'vertical_fiorini', 90.00::numeric),
  ('UP NEON', 'vertical_fiorini', 100.00::numeric),
  ('UP PHOTON', 'vertical_fiorini', 130.00::numeric),
  ('UP GOLD', 'vertical_fiorini', 180.00::numeric),
  ('Banho de Lua', 'shared', 60.00::numeric),
  ('Toalha higienizada', 'shared', 10.00::numeric)
) as prices(name, machine_code, amount)
join public.clinic_finance_catalog as catalog
  on catalog.name = prices.name
 and catalog.machine_code = prices.machine_code
on conflict (catalog_id, valid_from) do nothing;

alter table public.clinic_finance_categories enable row level security;
alter table public.clinic_finance_catalog enable row level security;
alter table public.clinic_finance_price_versions enable row level security;
alter table public.clinic_finance_goals enable row level security;
alter table public.clinic_finance_transaction_audit enable row level security;

do $$
declare
  v_table_name text;
begin
  foreach v_table_name in array array[
    'clinic_finance_categories',
    'clinic_finance_catalog',
    'clinic_finance_price_versions',
    'clinic_finance_goals'
  ] loop
    if not exists (
      select 1
      from pg_policies
      where schemaname = 'public'
        and tablename = v_table_name
        and policyname = 'allow all'
    ) then
      execute format(
        'create policy %I on public.%I for all using (true) with check (true)',
        'allow all',
        v_table_name
      );
    end if;
  end loop;
end;
$$;
