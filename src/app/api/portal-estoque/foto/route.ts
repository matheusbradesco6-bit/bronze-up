import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Produto inválido." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return Response.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ photo_data: string | null }[]>`select photo_data from public.portal_stock_products where id = ${id}`;
    if (!rows.length || !rows[0].photo_data) return Response.json({ error: "Foto não encontrada." }, { status: 404 });
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(rows[0].photo_data);
    if (!match) throw new Error("Foto armazenada inválida.");
    return new Response(Uint8Array.from(Buffer.from(match[2], "base64")), {
      headers: { "Content-Type": `image/${match[1]}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    console.error("Falha ao carregar foto do produto:", error);
    return Response.json({ error: "Não foi possível carregar a foto." }, { status: 500 });
  }
}
