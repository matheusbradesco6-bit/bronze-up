alter table public.portal_appointments
  add column automatic_message_status jsonb not null
  default '{"after_booking":false,"confirmation":false,"after_tan":false}'::jsonb,
  add constraint portal_appointments_automatic_message_status_valid
  check (
    jsonb_typeof(automatic_message_status) = 'object'
    and automatic_message_status ?& array['after_booking', 'confirmation', 'after_tan']
    and jsonb_typeof(automatic_message_status->'after_booking') = 'boolean'
    and jsonb_typeof(automatic_message_status->'confirmation') = 'boolean'
    and jsonb_typeof(automatic_message_status->'after_tan') = 'boolean'
  );
