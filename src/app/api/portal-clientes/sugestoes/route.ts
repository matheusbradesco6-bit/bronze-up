import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = (params.get("q") ?? "").trim();
  const includeScheduled = params.get("pacotes") === "1";
  const digits = query.replace(/\D/g, "");
  if (query.length < 2 || query.length > 120) {
    return NextResponse.json({ error: "Digite pelo menos dois caracteres para buscar clientes." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    type Candidate = { id: string; code: string; name: string; phone: string; email: string; birthDate: string | null; notes: string; skinType?: string | null; legacyAppointmentId?: string; lastVisitDate?: string };
    const clients = await sql<Candidate[]>`
      select c.id, c.code::text, c.name, c.phone, c.email, c.birth_date::text as "birthDate", c.notes, c.skin_type as "skinType"
      from public.portal_clients c
      where (left(lower(btrim(c.name)), char_length(lower(${query}::text))) = lower(${query}::text)
        or (${digits.length >= 3} and position(${digits}::text in c.phone_key) > 0))
        and (${includeScheduled} or exists (
          select 1 from public.portal_appointments a
          where (a.client_id = c.id or a.companion_client_id = c.id
            or (a.client_id is null and a.companion_client_id is distinct from c.id and c.phone_key is not null
              and nullif(regexp_replace(a.customer_phone, '[^0-9]', '', 'g'), '') = c.phone_key))
            and a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute'
              <= now() at time zone 'America/Sao_Paulo'
        ))
      order by c.name, c.code limit 51`;
    const legacy = await sql<{ id: string; name: string; phone: string; email: string; birthDate: string | null; notes: string; date: string }[]>`
      select id, name, phone, email, "birthDate", notes, date from (
        select a.id, a.customer_name as name, a.customer_phone as phone, a.customer_email as email,
          a.customer_birth_date::text as "birthDate", a.notes, a.appointment_date::text as date,
          row_number() over (
            partition by coalesce(nullif(regexp_replace(a.customer_phone, '[^0-9]', '', 'g'), ''), 'sem-telefone:' || a.id)
            order by a.appointment_date desc, a.appointment_time desc, a.id
          ) as occurrence
        from public.portal_appointments a
        where a.client_id is null
          and (left(lower(btrim(a.customer_name)), char_length(lower(${query}::text))) = lower(${query}::text)
            or (${digits.length >= 3} and position(${digits}::text in regexp_replace(a.customer_phone, '[^0-9]', '', 'g')) > 0))
          and a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute'
            <= now() at time zone 'America/Sao_Paulo'
          and not exists (
            select 1 from public.portal_clients c
            where c.phone_key = nullif(regexp_replace(a.customer_phone, '[^0-9]', '', 'g'), '')
          )
      ) candidates where occurrence = 1 order by name, date desc, id limit 51`;
    const combined: Candidate[] = [
      ...clients,
      ...legacy.map((item) => ({
        id: `antigo-${item.id}`, code: "Agendamento antigo", name: item.name, phone: item.phone,
        email: item.email, birthDate: item.birthDate, notes: item.notes,
        legacyAppointmentId: item.id, lastVisitDate: item.date,
      })),
    ];
    combined.sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.code.localeCompare(b.code));
    return NextResponse.json({ clients: combined.slice(0, 50), hasMore: combined.length > 50 }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao buscar sugestões de clientes:", error);
    return NextResponse.json({ error: "Não foi possível buscar clientes." }, { status: 500 });
  }
}
