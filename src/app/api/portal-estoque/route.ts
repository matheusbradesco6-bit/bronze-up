import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MovementKind = "cadastro" | "saida";
type ProductRow = {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit_price_cents: number;
  has_photo: boolean;
  last_kind: MovementKind;
  last_at: string;
};
type MovementRow = { id: string; product_name: string; kind: MovementKind; quantity: number; created_at: string };

function validPhoto(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1398140) return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length || bytes.length > 1024 * 1024 || bytes.toString("base64") !== match[2]) return false;
  if (match[1] === "png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (match[1] === "jpeg") return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

export async function GET() {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const products = await sql<ProductRow[]>`
      select p.id, p.name, p.category, p.quantity, p.unit_price_cents, p.photo_data is not null as has_photo,
        m.kind as last_kind, m.created_at as last_at
      from public.portal_stock_products p
      join lateral (
        select kind, created_at from public.portal_stock_movements
        where product_id = p.id order by id desc limit 1
      ) m on true
      order by p.name, p.id
    `;
    const movements = await sql<MovementRow[]>`
      select m.id, p.name as product_name, m.kind, m.quantity, m.created_at
      from public.portal_stock_movements m
      join public.portal_stock_products p on p.id = m.product_id
      order by m.id desc limit 8
    `;
    const categories = await sql<{ name: string }[]>`select name from public.portal_stock_categories order by name`;
    return NextResponse.json({
      products: products.map((p) => ({
        id: p.id, name: p.name, category: p.category, quantity: p.quantity,
        unitPriceCents: p.unit_price_cents, hasPhoto: p.has_photo, lastKind: p.last_kind, lastAt: p.last_at,
      })),
      movements: movements.map((m) => ({
        id: String(m.id), productName: m.product_name, kind: m.kind, quantity: m.quantity, createdAt: m.created_at,
      })),
      categories: categories.map((category) => category.name),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar estoque:", error);
    return NextResponse.json({ error: "Não foi possível carregar o estoque." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do produto inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("name" in body) || typeof body.name !== "string"
    || body.name.trim().length < 1 || body.name.trim().length > 120
    || !("category" in body) || typeof body.category !== "string" || body.category.trim().length < 1 || body.category.trim().length > 80
    || !("quantity" in body) || typeof body.quantity !== "number" || !Number.isSafeInteger(body.quantity) || body.quantity < 0 || body.quantity > 1000000
    || !("unitPriceCents" in body) || typeof body.unitPriceCents !== "number" || !Number.isSafeInteger(body.unitPriceCents) || body.unitPriceCents < 0 || body.unitPriceCents > 99999999) {
    return NextResponse.json({ error: "Informe nome, categoria, quantidade e preço unitário válidos." }, { status: 400 });
  }
  if ("photo" in body && body.photo !== null && !validPhoto(body.photo)) {
    return NextResponse.json({ error: "A foto deve ser PNG, JPEG ou WebP e ter no máximo 1 MB." }, { status: 400 });
  }
  const photo = "photo" in body && typeof body.photo === "string" ? body.photo : null;
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const id = randomUUID();
    await sql`
      with category as (
        insert into public.portal_stock_categories as c (name) values (${body.category.trim()})
        on conflict (lower(name)) do update set name = c.name returning name
      ), product as (
        insert into public.portal_stock_products (id, name, category, quantity, unit_price_cents, photo_data)
        select ${id}, ${body.name.trim()}, category.name, ${body.quantity}, ${body.unitPriceCents}, ${photo} from category
        returning id, quantity
      )
      insert into public.portal_stock_movements (product_id, kind, quantity)
      select id, 'cadastro', quantity from product
    `;
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    console.error("Falha ao cadastrar produto:", error);
    return NextResponse.json({ error: "Não foi possível cadastrar o produto." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados do produto inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("id" in body) || typeof body.id !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)) {
    return NextResponse.json({ error: "Informe um produto válido." }, { status: 400 });
  }
  const quantity = "quantity" in body ? body.quantity : 1;
  if (typeof quantity !== "number" || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000) {
    return NextResponse.json({ error: "Informe uma quantidade inteira maior que zero." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const rows = await sql<{ product_id: string }[]>`
      with product as (
        update public.portal_stock_products set quantity = quantity - ${quantity}
        where id = ${body.id} and quantity >= ${quantity} returning id
      )
      insert into public.portal_stock_movements (product_id, kind, quantity)
      select id, 'saida', ${quantity} from product returning product_id
    `;
    if (!rows.length) return NextResponse.json({ error: "Produto não encontrado ou quantidade indisponível em estoque. Atualize para conferir." }, { status: 409 });
    return NextResponse.json({ id: rows[0].product_id });
  } catch (error) {
    console.error("Falha ao retirar produto:", error);
    return NextResponse.json({ error: "Não foi possível retirar o produto." }, { status: 500 });
  }
}
