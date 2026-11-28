import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAdminSessionToken } from "@/lib/admin-session";
import { getPortalAuthConfiguration, portalSessionCookieName, portalSessionDurationSeconds } from "@/lib/portal-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqual(value: string, expected: string) {
  const given = Buffer.from(value);
  const configured = Buffer.from(expected);
  return given.length === configured.length && timingSafeEqual(given, configured);
}

export async function POST(request: NextRequest) {
  const configuration = getPortalAuthConfiguration();
  if (!configuration) {
    return NextResponse.json({ error: "O acesso ao portal ainda não está configurado no servidor." }, { status: 503 });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Não foi possível ler os dados enviados." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("username" in body) || !("password" in body)
    || typeof body.username !== "string" || typeof body.password !== "string"
    || body.username.length > 120 || body.password.length > 256) {
    return NextResponse.json({ error: "Informe usuário e senha." }, { status: 400 });
  }

  try {
    if (!safeEqual(body.username.trim(), configuration.username) || !safeEqual(body.password, configuration.password)) {
      return NextResponse.json({ error: "Usuário ou senha incorretos." }, { status: 401 });
    }
    const token = await createAdminSessionToken(configuration.username, configuration.secret);
    const response = NextResponse.json({ success: true });
    response.cookies.set(portalSessionCookieName, token, {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict",
      path: "/", maxAge: portalSessionDurationSeconds,
    });
    return response;
  } catch (error) {
    console.error("Falha ao autenticar acesso ao portal:", error);
    return NextResponse.json({ error: "Não foi possível autenticar. Verifique a configuração do portal e tente novamente." }, { status: 503 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(portalSessionCookieName, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0,
  });
  return response;
}
