import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import { isAutomaticMessageKey } from "@/app/portal-agendamentos/automatic-message";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function PATCH(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados de checklist inválidos." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || !("id" in body) || typeof body.id !== "string" || !validId(body.id)
    || !("kind" in body) || !isAutomaticMessageKey(body.kind)
    || !("sent" in body) || typeof body.sent !== "boolean") {
    return NextResponse.json({ error: "Informe um agendamento, mensagem e situação válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ automatic_message_status: Record<string, boolean> }[]>`
      update public.portal_appointments
      set automatic_message_status = jsonb_set(automatic_message_status, array[${body.kind}], to_jsonb(${body.sent}), true)
      where id = ${body.id}
      returning automatic_message_status
    `;
    if (!rows.length) return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    return NextResponse.json({ messageStatus: rows[0].automatic_message_status }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao atualizar checklist de mensagens:", error);
    return NextResponse.json({ error: "Não foi possível salvar o checklist da mensagem." }, { status: 500 });
  }
}
