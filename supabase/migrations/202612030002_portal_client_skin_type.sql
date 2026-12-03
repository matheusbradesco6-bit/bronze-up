alter table public.portal_clients
  add column skin_type text check (skin_type in ('branca', 'parda', 'negra'));
