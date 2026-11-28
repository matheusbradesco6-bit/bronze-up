import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "9998-12-31") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(value);
}

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const blocks = await sql`select id, to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI') as start, to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI') as "end", all_day as "allDay", reason from public.portal_blocks order by starts_at, id`;
    return NextResponse.json({ blocks }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar bloqueios:", error);
    return NextResponse.json({ error: "Não foi possível carregar os bloqueios." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do bloqueio inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("startDate" in body) || !("endDate" in body) || !("startTime" in body) || !("endTime" in body) || !("allDay" in body) || !("reason" in body)
    || !validDate(body.startDate) || !validDate(body.endDate) || !validTime(body.startTime) || !validTime(body.endTime)
    || typeof body.allDay !== "boolean" || typeof body.reason !== "string" || body.reason.length > 2000) {
    return NextResponse.json({ error: "Informe datas e horários válidos." }, { status: 400 });
  }

  const start = `${body.startDate}T${body.allDay ? "00:00" : body.startTime}`;
  const end = body.allDay
    ? new Date(new Date(`${body.endDate}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 16)
    : `${body.endDate}T${body.endTime}`;
  if (start >= end) return NextResponse.json({ error: "O fim do bloqueio deve ser posterior ao início." }, { status: 400 });
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const id = randomUUID();
    // Cast through text to preserve the chosen local time without driver timezone conversion.
    await sql`insert into public.portal_blocks (id, starts_at, ends_at, all_day, reason) values (${id}, ${start}::text::timestamp, ${end}::text::timestamp, ${body.allDay}, ${body.reason.trim()})`;
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("portal_existing_appointment")) {
      return NextResponse.json({ error: "Já existe um agendamento nesse período. Escolha outro horário." }, { status: 409 });
    }

    console.error("Falha ao salvar bloqueio:", error);
    return NextResponse.json({ error: "Não foi possível salvar o bloqueio." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("ids" in body) || !Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 100 || !body.ids.every((id: unknown) => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id))) {
    return NextResponse.json({ error: "Selecione bloqueios válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const ids: string[] = body.ids;
    await sql`delete from public.portal_blocks where id in ${sql(ids)}`;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Falha ao remover bloqueios:", error);
    return NextResponse.json({ error: "Não foi possível remover os bloqueios." }, { status: 500 });
  }
}
