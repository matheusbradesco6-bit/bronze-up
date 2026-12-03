import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const validId = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("targetId" in body) || !("sourceId" in body)
    || !validId(body.targetId) || !validId(body.sourceId) || body.targetId === body.sourceId) {
    return NextResponse.json({ error: "Selecione dois cadastros diferentes." }, { status: 400 });
  }
  const { targetId, sourceId } = body;
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const merged = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      const clients = await tx<{ id: string; phone: string; email: string; birth_date: string | null; notes: string; skin_type: string | null }[]>`select id, phone, email, birth_date::text, notes, skin_type from public.portal_clients where id in (${targetId}, ${sourceId}) order by id for update`;
      const target = clients.find((client) => client.id === targetId);
      const source = clients.find((client) => client.id === sourceId);
      if (!target || !source) return false;
      const [shared] = await tx<{ id: string }[]>`select id from public.portal_appointments where (client_id=${targetId} and companion_client_id=${sourceId}) or (client_id=${sourceId} and companion_client_id=${targetId}) limit 1`;
      if (shared) return "shared" as const;
      await tx`update public.portal_appointments set client_id=${targetId} where client_id=${sourceId}`;
      await tx`update public.portal_appointments set companion_client_id=${targetId} where companion_client_id=${sourceId}`;
      await tx`delete from public.portal_clients where id=${sourceId}`;
      await tx`update public.portal_clients set phone=${target.phone || source.phone}, email=${target.email || source.email}, birth_date=${target.birth_date || source.birth_date}, notes=${target.notes || source.notes}, skin_type=${target.skin_type ?? source.skin_type ?? null} where id=${targetId}`;
      return true;
    });
    if (merged === "shared") return NextResponse.json({ error: "Não é possível mesclar clientes que participam do mesmo agendamento." }, { status: 409 });
    if (!merged) return NextResponse.json({ error: "Um dos cadastros não foi encontrado." }, { status: 404 });
    return NextResponse.json({ merged: true });
  } catch (error) {
    console.error("Falha ao mesclar clientes:", error);
    return NextResponse.json({ error: "Não foi possível mesclar os cadastros. Nenhuma alteração foi salva." }, { status: 500 });
  }
}
