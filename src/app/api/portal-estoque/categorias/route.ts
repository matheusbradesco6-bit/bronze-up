import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados da categoria inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("name" in body) || typeof body.name !== "string"
    || body.name.trim().length < 1 || body.name.trim().length > 80) {
    return NextResponse.json({ error: "Informe um nome de categoria válido." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ name: string }[]>`insert into public.portal_stock_categories (name) values (${body.name.trim()}) on conflict (lower(name)) do nothing returning name`;
    if (!rows.length) return NextResponse.json({ error: "Esta categoria já existe." }, { status: 409 });
    return NextResponse.json({ name: rows[0].name }, { status: 201 });
  } catch (error) {
    console.error("Falha ao criar categoria do estoque:", error);
    return NextResponse.json({ error: "Não foi possível criar a categoria." }, { status: 500 });
  }
}
