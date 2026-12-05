import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import { isAutomaticMessageKey, type AutomaticMessage } from "@/app/portal-agendamentos/automatic-message";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const messages = await sql<AutomaticMessage[]>`select kind, content, version from public.portal_automatic_messages order by kind`;
    return NextResponse.json({ messages }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar mensagens automáticas:", error);
    return NextResponse.json({ error: "Não foi possível carregar as mensagens." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados da mensagem inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("kind" in body) || !isAutomaticMessageKey(body.kind)
    || !("content" in body) || typeof body.content !== "string" || body.content.length > 5000
    || !("version" in body) || typeof body.version !== "number" || !Number.isSafeInteger(body.version) || body.version < 0 || body.version >= 2147483647) {
    return NextResponse.json({ error: "Informe uma mensagem válida de até 5.000 caracteres." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = body.version === 0
      ? await sql<{ version: number }[]>`insert into public.portal_automatic_messages (kind, content) values (${body.kind}, ${body.content}) on conflict (kind) do nothing returning version`
      : await sql<{ version: number }[]>`update public.portal_automatic_messages set content = ${body.content}, version = version + 1 where kind = ${body.kind} and version = ${body.version} returning version`;
    if (!rows.length) return NextResponse.json({ error: "Esta mensagem foi alterada por outra pessoa. Copie seu texto e recarregue a página antes de salvar." }, { status: 409 });
    return NextResponse.json({ version: rows[0].version });
  } catch (error) {
    console.error("Falha ao salvar mensagem automática:", error);
    return NextResponse.json({ error: "Não foi possível salvar a mensagem." }, { status: 500 });
  }
}
