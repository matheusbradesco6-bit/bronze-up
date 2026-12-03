update public.portal_appointments a
set client_id = c.id
from public.portal_clients c
where a.client_id is null
  and c.phone_key is not null
  and nullif(regexp_replace(a.customer_phone, '[^0-9]', '', 'g'), '') = c.phone_key
  and a.companion_client_id is distinct from c.id;
