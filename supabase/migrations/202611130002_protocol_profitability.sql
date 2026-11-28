-- Add protocol cost composition and immutable per-sale profitability snapshots.
alter table public.clinic_finance_catalog
  add column if not exists brand text,
  add column if not exists supplier text,
  add column if not exists purchase_price numeric(14, 2)
    check (purchase_price is null or purchase_price >= 0),
  add column if not exists package_quantity numeric(14, 3)
    check (package_quantity is null or package_quantity > 0),
  add column if not exists unit_measure text
    check (unit_measure is null or unit_measure in ('ml', 'g', 'unidade')),
  add column if not exists last_price_update date;

alter table public.clinic_finance_catalog
  alter column unit_cost type numeric(14, 6);

create table if not exists public.clinic_protocol_recipes (
  id bigint generated always as identity primary key,
  catalog_id bigint not null unique
    references public.clinic_finance_catalog(id) on delete restrict,
  duration_minutes integer not null check (duration_minutes > 0),
  energy_cost numeric(14, 2) not null default 0 check (energy_cost >= 0),
  disposables_cost numeric(14, 2) not null default 0 check (disposables_cost >= 0),
  variable_labor_cost numeric(14, 2) not null default 0 check (variable_labor_cost >= 0),
  payment_fee_percent numeric(7, 4) not null default 0 check (payment_fee_percent between 0 and 100),
  variable_tax_percent numeric(7, 4) not null default 0 check (variable_tax_percent between 0 and 100),
  other_variable_cost numeric(14, 2) not null default 0 check (other_variable_cost >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_protocol_recipe_items (
  id bigint generated always as identity primary key,
  recipe_id bigint not null
    references public.clinic_protocol_recipes(id) on delete cascade,
  product_catalog_id bigint not null
    references public.clinic_finance_catalog(id) on delete restrict,
  quantity numeric(14, 3) not null check (quantity > 0),
  unique (recipe_id, product_catalog_id)
);

alter table public.clinic_transactions
  add column if not exists service_quantity integer not null default 1
    check (service_quantity > 0),
  add column if not exists profitability_snapshot jsonb;

drop trigger if exists clinic_finance_transaction_audit_trigger
  on public.clinic_transactions;
create trigger clinic_finance_transaction_audit_trigger
after insert or delete
or update of date, category, type, value, discount, juros,
  finance_category_id, finance_catalog_id, price_version_id,
  unit_cost_snapshot, payment_method, payment_status,
  transaction_status, manual_price_override, service_quantity,
  profitability_snapshot
on public.clinic_transactions
for each row execute function public.audit_clinic_finance_transaction();

alter table public.clinic_protocol_recipes enable row level security;
alter table public.clinic_protocol_recipe_items enable row level security;

do $$
declare
  v_table_name text;
begin
  foreach v_table_name in array array[
    'clinic_protocol_recipes',
    'clinic_protocol_recipe_items'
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
