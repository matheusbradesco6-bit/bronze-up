create table public.portal_automatic_messages (
  kind text primary key check (kind in ('after_booking', 'confirmation', 'after_tan')),
  content text not null check (char_length(content) <= 5000),
  version integer not null default 1 check (version > 0)
);

alter table public.portal_automatic_messages enable row level security;
revoke all on public.portal_automatic_messages from anon, authenticated;
