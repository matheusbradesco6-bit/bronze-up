import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import type { ClientAppointment } from "@/app/portal-agendamentos/portal-client";
import { validPackageSession } from "@/app/portal-agendamentos/portal-package-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Cliente inválida." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const [client] = await sql<{ id: string; code: string; name: string; phone: string; email: string; birthDate: string | null; notes: string; skinType: string | null }[]>`
      select id, code::text, name, phone, email, birth_date::text as "birthDate", notes, skin_type as "skinType"
      from public.portal_clients where id=${id}`;
    if (!client) return NextResponse.json({ error: "Cliente não encontrada." }, { status: 404 });
    const appointments = await sql<ClientAppointment[]>`
      select a.id, a.appointment_date::text as date, left(a.appointment_time::text, 5) as time,
        a.duration_minutes as "durationMinutes", a.moon_bath as "moonBath", a.deposit_cents as "depositCents",
        case when a.companion_client_id=c.id then a.customer_name else companion.name end as "otherParticipant",
        a.services, a.notes, case when a.client_id=c.id then a.package_session else null end as "packageSession"
      from public.portal_appointments a
      join public.portal_clients c on c.id=${id}
      left join public.portal_clients companion on companion.id=a.companion_client_id
      where a.client_id=c.id or a.companion_client_id=c.id
        or (a.client_id is null and a.companion_client_id is distinct from c.id and c.phone_key is not null
          and nullif(regexp_replace(a.customer_phone, '[^0-9]', '', 'g'), '')=c.phone_key)
      order by a.appointment_date desc, a.appointment_time desc, a.id`;
    if (appointments.some((appointment) => appointment.packageSession != null && !validPackageSession(appointment.packageSession))) {
      throw new Error("Sessão de pacote inválida na ficha.");
    }
    return NextResponse.json({ client, appointments }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar ficha da cliente:", error);
    return NextResponse.json({ error: "Não foi possível carregar a ficha da cliente." }, { status: 500 });
  }
}
