alter table public.portal_stock_movements
  drop constraint portal_stock_movements_check,
  add constraint portal_stock_movements_check
    check ((kind = 'cadastro' and quantity between 0 and 1000000)
      or (kind = 'saida' and quantity between 1 and 1000000));
