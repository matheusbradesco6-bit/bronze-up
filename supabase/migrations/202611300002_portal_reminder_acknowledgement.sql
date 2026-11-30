alter table public.portal_reminders
  add column if not exists acknowledged_at timestamptz;
