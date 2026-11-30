create table if not exists public.portal_stock_products (
  id uuid primary key,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category text not null check (char_length(trim(category)) between 1 and 80),
  quantity integer not null check (quantity between 0 and 1000000),
  unit_price_cents integer not null check (unit_price_cents between 0 and 99999999),
  created_at timestamptz not null default now()
);

create table if not exists public.portal_stock_movements (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.portal_stock_products(id),
  kind text not null check (kind in ('cadastro', 'saida')),
  quantity integer not null check ((kind = 'cadastro' and quantity between 0 and 1000000) or (kind = 'saida' and quantity = 1)),
  created_at timestamptz not null default now()
);

create index if not exists portal_stock_movements_product_idx on public.portal_stock_movements (product_id, id desc);
alter table public.portal_stock_products enable row level security;
alter table public.portal_stock_movements enable row level security;
revoke all on public.portal_stock_products, public.portal_stock_movements from anon, authenticated;
revoke all on sequence public.portal_stock_movements_id_seq from anon, authenticated;
