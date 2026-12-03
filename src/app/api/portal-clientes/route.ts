import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import { validClientFields } from "@/app/portal-agendamentos/portal-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = { id: string; code: string; name: string; phone: string; email: string; birth_date: string | null; notes: string; skin_type: string | null };
const map = (row: Row) => ({ id: row.id, code: row.code, name: row.name, phone: row.phone, email: row.email, birthDate: row.birth_date, notes: row.notes, skinType: row.skin_type });
const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

function failure(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
    return NextResponse.json({ error: "Este telefone já está cadastrado para outra cliente." }, { status: 409 });
  }
  if (typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
    return NextResponse.json({ error: "Não é possível excluir clientes com agendamentos vinculados." }, { status: 409 });
  }
  console.error("Falha na operação de clientes:", error);
  return NextResponse.json({ error: "Não foi possível concluir a operação de clientes." }, { status: 500 });
}

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<Row[]>`select id, code::text, name, phone, email, birth_date::text, notes, skin_type from public.portal_clients order by code`;
    return NextResponse.json({ clients: rows.map(map) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return failure(error); }
}

async function save(request: Request, editing: boolean) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (!validClientFields(body) || (editing && (!("id" in body) || !validId(body.id)))) {
    return NextResponse.json({ error: "Informe dados válidos para a cliente." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  const id = editing && "id" in body && validId(body.id) ? body.id : randomUUID();
  const { name, phone, email, birthDate, notes } = body;
  try {
    const rows = editing
      ? await sql<Row[]>`update public.portal_clients set name=${name.trim()}, phone=${phone.trim()}, email=${email.trim()}, birth_date=${birthDate}, notes=${notes.trim()} where id=${id} returning id, code::text, name, phone, email, birth_date::text, notes, skin_type`
      : await sql<Row[]>`insert into public.portal_clients (id, name, phone, email, birth_date, notes) values (${id}, ${name.trim()}, ${phone.trim()}, ${email.trim()}, ${birthDate}, ${notes.trim()}) returning id, code::text, name, phone, email, birth_date::text, notes, skin_type`;
    if (!rows.length) return NextResponse.json({ error: "Cliente não encontrada." }, { status: 404 });
    return NextResponse.json({ client: map(rows[0]) }, { status: editing ? 200 : 201 });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) { return save(request, false); }
export async function PUT(request: Request) { return save(request, true); }

export async function DELETE(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("ids" in body) || !Array.isArray(body.ids) || !body.ids.length || body.ids.length > 100 || !body.ids.every(validId)) {
    return NextResponse.json({ error: "Selecione até 100 clientes válidas." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql`delete from public.portal_clients where id in ${sql(body.ids)} returning id`;
    return NextResponse.json({ deleted: rows.length });
  } catch (error) { return failure(error); }
}
