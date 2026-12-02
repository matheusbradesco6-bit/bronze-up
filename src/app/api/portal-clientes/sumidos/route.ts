import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const months = Number(params.get("months") ?? "2");
  const visits = Number(params.get("visits") ?? "5");
  if (!Number.isInteger(months) || months < 0 || months > 120 || !Number.isInteger(visits) || visits < 1 || visits > 10000) {
    return NextResponse.json({ error: "Informe um período e uma quantidade de visitas válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const clients = await sql`
      with clock as (select current_timestamp at time zone 'America/Sao_Paulo' as now_local),
      participants as (
        select a.*, participant.client_id as participant_id
        from public.portal_appointments a
        cross join lateral (values (a.client_id), (a.companion_client_id)) as participant(client_id)
        where participant.client_id is not null
      ),
      activity as (
        select a.participant_id as client_id,
          count(*) filter (where a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute' < clock.now_local)::int as visits,
          max(a.appointment_date + a.appointment_time) filter (where a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute' < clock.now_local) as last_visit,
          bool_or(a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute' >= clock.now_local) as has_future
        from participants a cross join clock
        group by a.participant_id
      )
      select c.id, c.code::text as code, c.name, c.phone, c.email, activity.visits,
        to_char(activity.last_visit, 'YYYY-MM-DD') as "lastVisit"
      from activity join public.portal_clients c on c.id = activity.client_id cross join clock
      where activity.visits >= ${visits} and not activity.has_future
        and activity.last_visit <= clock.now_local - ${months} * interval '1 month'
      order by activity.last_visit, c.name, c.id
    `;
    return NextResponse.json({ clients }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar clientes sumidas:", error);
    return NextResponse.json({ error: "Não foi possível carregar as clientes sumidas." }, { status: 500 });
  }
}
