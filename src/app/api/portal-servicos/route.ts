import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ServiceRow = {
  id: string;
  name: string;
  price_cents: number | null;
  duration_minutes: number;
};

function mapService(row: ServiceRow) {
  return { id: row.id, name: row.name, priceCents: row.price_cents, durationMinutes: row.duration_minutes };
}

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<ServiceRow[]>`
      select id, name, price_cents, duration_minutes from public.portal_services order by name, id
    `;
    return NextResponse.json({ services: rows.map(mapService) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar serviços do portal:", error);
    return NextResponse.json({ error: "Não foi possível carregar os serviços." }, { status: 500 });
  }
}

const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

async function save(request: Request, editing: boolean) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados do serviço inválidos." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || !("name" in body) || !("priceCents" in body) || !("durationMinutes" in body)
    || typeof body.name !== "string" || body.name.trim().length < 1 || body.name.trim().length > 120
    || !(body.priceCents === null || (typeof body.priceCents === "number" && Number.isInteger(body.priceCents) && body.priceCents >= 0 && body.priceCents <= 99999999))
    || typeof body.durationMinutes !== "number" || !Number.isInteger(body.durationMinutes)
    || body.durationMinutes < 15 || body.durationMinutes > 765 || body.durationMinutes % 15 !== 0
    || (editing && (!("id" in body) || !validId(body.id)))) {
    return NextResponse.json({ error: "Informe nome, preço válido e duração de pelo menos 15 minutos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const id = editing && "id" in body && validId(body.id) ? body.id : randomUUID();
    const { name, priceCents, durationMinutes } = body;
    const rows = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      return editing
        ? tx<ServiceRow[]>`update public.portal_services set name=${name.trim()}, price_cents=${priceCents}, duration_minutes=${durationMinutes} where id=${id} returning id, name, price_cents, duration_minutes`
        : tx<ServiceRow[]>`insert into public.portal_services (id, name, price_cents, duration_minutes) values (${id}, ${name.trim()}, ${priceCents}, ${durationMinutes}) returning id, name, price_cents, duration_minutes`;
    });
    if (!rows.length) return NextResponse.json({ error: "Serviço não encontrado." }, { status: 404 });
    return NextResponse.json({ service: mapService(rows[0]) }, { status: editing ? 200 : 201 });
  } catch (error) {
    console.error("Falha ao salvar serviço do portal:", error);
    return NextResponse.json({ error: "Não foi possível salvar o serviço." }, { status: 500 });
  }
}

export async function POST(request: Request) { return save(request, false); }
export async function PUT(request: Request) { return save(request, true); }

export async function DELETE(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("ids" in body) || !Array.isArray(body.ids)
    || body.ids.length < 1 || body.ids.length > 100 || !body.ids.every(validId)) {
    return NextResponse.json({ error: "Selecione até 100 serviços válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  const ids: string[] = body.ids;
  try {
    const deleted = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      return tx`delete from public.portal_services where id in ${tx(ids)} returning id`;
    });
    return NextResponse.json({ deleted: deleted.length });
  } catch (error) {
    console.error("Falha ao excluir serviços:", error);
    return NextResponse.json({ error: "Não foi possível excluir os serviços." }, { status: 500 });
  }
}
