import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const period = new URL(request.url).searchParams.get("period");
  if (period !== null && period !== "year") {
    return NextResponse.json({ error: "Período inválido." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });

  try {
    const rows = await sql<{
      year: number; id: string | null; code: string | null; name: string | null; days: number | null; points: number | null;
    }[]>`
      with clock as (
        select current_timestamp at time zone 'America/Sao_Paulo' as now_local
      ), ranking as (
        select c.id, c.code::text as code, c.name,
          count(distinct a.appointment_date)::int as days,
          (count(distinct a.appointment_date) * 100)::int as points
        from public.portal_appointments a
        join public.portal_clients c on c.id = a.client_id or c.id = a.companion_client_id
        cross join clock
        where a.appointment_date + a.appointment_time + a.duration_minutes * interval '1 minute' < clock.now_local
          and (not ${period === "year"} or (
            a.appointment_date >= date_trunc('year', clock.now_local)::date
            and a.appointment_date < (date_trunc('year', clock.now_local) + interval '1 year')::date
          ))
        group by c.id, c.code, c.name
      )
      select extract(year from clock.now_local)::int as year, ranking.*
      from clock left join ranking on true
      order by ranking.days desc nulls last, ranking.name, ranking.id
    `;
    const clients = rows.filter((row) => row.id !== null).map(({ id, code, name, days, points }) => ({ id, code, name, days, points }));
    return NextResponse.json({ clients, year: rows[0].year }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar ranking de fidelidade:", error);
    return NextResponse.json({ error: "Não foi possível carregar o ranking de fidelidade." }, { status: 500 });
  }
}
