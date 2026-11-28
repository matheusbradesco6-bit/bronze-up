create table if not exists public.portal_blocks (
  id text primary key,
  starts_at timestamp without time zone not null,
  ends_at timestamp without time zone not null,
  all_day boolean not null default false,
  reason text not null default '' check (char_length(reason) <= 2000),
  created_at timestamptz not null default now(),
  check (starts_at < ends_at)
);

alter table public.portal_blocks enable row level security;
revoke all on public.portal_blocks from anon, authenticated;

create or replace function public.portal_check_schedule_conflict()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'portal_schedule_requires_read_committed';
  end if;
  perform pg_advisory_xact_lock(74328910);
  if tg_table_name = 'portal_blocks' then
    if exists (
      select 1 from public.portal_appointments a
      where a.appointment_date + a.appointment_time < new.ends_at
        and a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute' > new.starts_at
    ) then
      raise exception using errcode = 'P0001', message = 'portal_existing_appointment';
    end if;
  else
    if exists (
      select 1 from public.portal_blocks b
      where b.starts_at < new.appointment_date + new.appointment_time + new.duration_minutes * interval '1 minute'
        and b.ends_at > new.appointment_date + new.appointment_time
    ) then
      raise exception using errcode = 'P0001', message = 'portal_blocked_time';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists portal_blocks_check_schedule on public.portal_blocks;
create trigger portal_blocks_check_schedule before insert or update on public.portal_blocks
for each row execute function public.portal_check_schedule_conflict();
drop trigger if exists portal_appointments_check_blocks on public.portal_appointments;
create trigger portal_appointments_check_blocks before insert or update on public.portal_appointments
for each row execute function public.portal_check_schedule_conflict();
