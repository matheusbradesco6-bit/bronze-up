create table if not exists public.portal_stock_categories (
  name text primary key check (name = trim(name) and char_length(name) between 1 and 80)
);

create unique index if not exists portal_stock_categories_name_ci_idx on public.portal_stock_categories (lower(name));

insert into public.portal_stock_categories (name)
select distinct on (lower(trim(category))) trim(category)
from public.portal_stock_products
order by lower(trim(category)), trim(category)
on conflict do nothing;

alter table public.portal_stock_categories enable row level security;
revoke all on public.portal_stock_categories from anon, authenticated;
