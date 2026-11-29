alter table public.portal_blocks
  add column if not exists series_id text;

create index if not exists portal_blocks_series_id_idx
  on public.portal_blocks (series_id) where series_id is not null;
