import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import { groupPackageSessions, validPackageSession } from "@/app/portal-agendamentos/portal-package-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: "Cliente inválida." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ package_session: unknown }[]>`
      select package_session from public.portal_appointments
      where client_id=${id} and package_session is not null order by created_at, id`;
    const sessions = rows.map((row) => {
      if (!validPackageSession(row.package_session)) throw new Error("Sessão de pacote inválida.");
      return row.package_session;
    });
    return NextResponse.json({ enrollments: groupPackageSessions(sessions) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao consultar pacotes da cliente:", error);
    return NextResponse.json({ error: "Não foi possível consultar os pacotes da cliente." }, { status: 500 });
  }
}
