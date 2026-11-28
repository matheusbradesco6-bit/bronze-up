import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import type { PackageItem } from "@/app/portal-agendamentos/portal-package";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PackageRow = { id: string; name: string; price_cents: number; items: PackageItem[] };
type InputItem = { id: string; sessions: number };
const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const mapPackage = (row: PackageRow) => ({ id: row.id, name: row.name, priceCents: row.price_cents, items: row.items });

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<PackageRow[]>`select id, name, price_cents, items from public.portal_packages order by name, id`;
    return NextResponse.json({ packages: rows.map(mapPackage) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar pacotes:", error);
    return NextResponse.json({ error: "Não foi possível carregar os pacotes." }, { status: 500 });
  }
}

async function save(request: Request, editing: boolean) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do pacote inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("name" in body) || typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 120
    || !("priceCents" in body) || typeof body.priceCents !== "number" || !Number.isInteger(body.priceCents) || body.priceCents < 0 || body.priceCents > 99999999
    || !("items" in body) || !Array.isArray(body.items) || body.items.length < 1 || body.items.length > 100
    || !body.items.every((item: unknown) => typeof item === "object" && item !== null && "id" in item && validId(item.id) && "sessions" in item && typeof item.sessions === "number" && Number.isInteger(item.sessions) && item.sessions >= 1 && item.sessions <= 1000)
    || new Set(body.items.map((item: InputItem) => item.id)).size !== body.items.length
    || (editing && (!("id" in body) || !validId(body.id)))) {
    return NextResponse.json({ error: "Informe nome, valor e serviços distintos com 1 a 1000 sessões." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  const id = editing && "id" in body && validId(body.id) ? body.id : randomUUID();
  const name = body.name.trim();
  const price = body.priceCents;
  const items: InputItem[] = body.items;
  try {
    const result = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      const previous = editing ? await tx<PackageRow[]>`select id, name, price_cents, items from public.portal_packages where id = ${id}` : [];
      if (editing && !previous.length) return { error: "Pacote não encontrado.", status: 404 } as const;
      const services = await tx<{ id: string; name: string }[]>`select id, name from public.portal_services where id in ${tx(items.map((item) => item.id))}`;
      const snapshots: PackageItem[] = [];
      for (const item of items) {
        const service = services.find((entry) => entry.id === item.id) ?? previous[0]?.items.find((entry) => entry.id === item.id);
        if (!service) return { error: "Um dos serviços não está mais disponível. Atualize a lista.", status: 400 } as const;
        snapshots.push({ id: item.id, name: service.name, sessions: item.sessions });
      }
      const rows = editing
        ? await tx<PackageRow[]>`update public.portal_packages set name=${name}, price_cents=${price}, items=${tx.json(snapshots)} where id=${id} returning id, name, price_cents, items`
        : await tx<PackageRow[]>`insert into public.portal_packages (id, name, price_cents, items) values (${id}, ${name}, ${price}, ${tx.json(snapshots)}) returning id, name, price_cents, items`;
      return { package: mapPackage(rows[0]) } as const;
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ package: result.package }, { status: editing ? 200 : 201 });
  } catch (error) {
    console.error("Falha ao salvar pacote:", error);
    return NextResponse.json({ error: "Não foi possível salvar o pacote." }, { status: 500 });
  }
}

export async function POST(request: Request) { return save(request, false); }
export async function PUT(request: Request) { return save(request, true); }

export async function DELETE(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("ids" in body) || !Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 100 || !body.ids.every(validId)) {
    return NextResponse.json({ error: "Selecione até 100 pacotes válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const ids: string[] = body.ids;
    const deleted = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      return tx`delete from public.portal_packages where id in ${tx(ids)} returning id`;
    });
    return NextResponse.json({ deleted: deleted.length });
  } catch (error) {
    console.error("Falha ao excluir pacotes:", error);
    return NextResponse.json({ error: "Não foi possível excluir os pacotes." }, { status: 500 });
  }
}
