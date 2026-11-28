-- Tabela de transações da clínica
create table if not exists clinic_transactions (
  id bigint generated always as identity primary key,
  month text not null,           -- "YYYY-MM"
  date text not null,            -- "YYYY-MM-DD"
  description text not null default '',
  category text not null,
  type text not null check (type in ('Receita', 'Despesa')),
  value text not null default '',
  discount text not null default '',
  row_order int not null default 0,
  created_at timestamptz default now()
);

-- Tabela de protocolos e preços
create table if not exists protocols (
  id bigint generated always as identity primary key,
  name text not null unique,
  value text not null,
  sort_order int not null default 0,
  created_at timestamptz default now()
);

-- Tabela de descrições personalizadas
create table if not exists custom_descriptions (
  id bigint generated always as identity primary key,
  name text not null unique,
  sort_order int not null default 0,
  created_at timestamptz default now()
);

-- Protocolos padrão
insert into protocols (name, value, sort_order) values
  ('UPBASIC', '80', 0),
  ('UP NEON', '90', 1),
  ('UP GLOW', '100', 2),
  ('UP PHOTON', '110', 3),
  ('UPGOLD', '165', 4),
  ('BANHO DE LUA', '59,90', 5)
on conflict (name) do nothing;

-- RLS desabilitado (acesso via service key no servidor ou publishable key com política aberta)
alter table clinic_transactions enable row level security;
alter table protocols enable row level security;
alter table custom_descriptions enable row level security;

-- Políticas públicas de leitura/escrita (painel é protegido por senha própria)
create policy "allow all" on clinic_transactions for all using (true) with check (true);
create policy "allow all" on protocols for all using (true) with check (true);
create policy "allow all" on custom_descriptions for all using (true) with check (true);
