import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1900-01-01" || value > "9999-12-31") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function GET(request: Request) {
  const date = new URL(request.url).searchParams.get("date");
  if (!validDate(date)) return NextResponse.json({ error: "Informe uma data válida." }, { status: 400 });
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const [row] = await sql<{ content: string; version: number; acknowledged: boolean }[]>`select content, version, acknowledged_at is not null as acknowledged from public.portal_reminders where reminder_date = ${date}`;
    return NextResponse.json({ content: row?.content ?? "", version: row?.version ?? 0, acknowledged: row?.acknowledged ?? false }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar lembrete:", error);
    return NextResponse.json({ error: "Não foi possível carregar o lembrete." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do lembrete inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("date" in body) || !validDate(body.date)
    || !("content" in body) || typeof body.content !== "string" || body.content.length > 5000
    || !("version" in body) || typeof body.version !== "number" || !Number.isSafeInteger(body.version) || body.version < 0 || body.version >= 2147483647) {
    return NextResponse.json({ error: "Informe uma data e um texto válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = body.version === 0
      ? await sql<{ version: number; acknowledged: boolean }[]>`insert into public.portal_reminders (reminder_date, content) values (${body.date}, ${body.content}) on conflict (reminder_date) do nothing returning version, acknowledged_at is not null as acknowledged`
      : await sql<{ version: number; acknowledged: boolean }[]>`update public.portal_reminders set content = ${body.content}, acknowledged_at = case when content is distinct from ${body.content} then null else acknowledged_at end, version = version + 1 where reminder_date = ${body.date} and version = ${body.version} returning version, acknowledged_at is not null as acknowledged`;
    if (!rows.length) return NextResponse.json({ error: "Este lembrete foi alterado por outra pessoa. Atualize antes de salvar novamente." }, { status: 409 });
    return NextResponse.json({ version: rows[0].version, acknowledged: rows[0].acknowledged });
  } catch (error) {
    console.error("Falha ao salvar lembrete:", error);
    return NextResponse.json({ error: "Não foi possível salvar o lembrete." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do lembrete inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("date" in body) || !validDate(body.date)
    || !("version" in body) || typeof body.version !== "number" || !Number.isSafeInteger(body.version) || body.version < 1 || body.version > 2147483647) {
    return NextResponse.json({ error: "Informe um lembrete válido." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ version: number }[]>`update public.portal_reminders set acknowledged_at = coalesce(acknowledged_at, now()) where reminder_date = ${body.date} and version = ${body.version} and content ~ '[^[:space:]]' returning version`;
    if (!rows.length) return NextResponse.json({ error: "O lembrete mudou ou não está disponível. Atualize antes de confirmar a leitura." }, { status: 409 });
    return NextResponse.json({ acknowledged: true, version: rows[0].version });
  } catch (error) {
    console.error("Falha ao confirmar leitura do lembrete:", error);
    return NextResponse.json({ error: "Não foi possível confirmar a leitura." }, { status: 500 });
  }
}
