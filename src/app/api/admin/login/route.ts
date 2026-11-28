import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  adminSessionCookieName,
  adminSessionDurationSeconds,
  createAdminSessionToken,
  getAdminAuthConfiguration,
} from "@/lib/admin-session";

export const runtime = "nodejs";

function safeEqual(value: string, expected: string) {
  const valueBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return valueBuffer.length === expectedBuffer.length && timingSafeEqual(valueBuffer, expectedBuffer);
}

export async function POST(request: NextRequest) {
  const configuration = getAdminAuthConfiguration();
  if (!configuration) {
    return NextResponse.json(
      { error: "O acesso administrativo ainda não foi configurado com uma senha segura no servidor." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Não foi possível ler os dados enviados." }, { status: 400 });
  }

  if (
    typeof body !== "object"
    || body === null
    || !("username" in body)
    || !("password" in body)
    || typeof body.username !== "string"
    || typeof body.password !== "string"
  ) {
    return NextResponse.json({ error: "Informe usuário e senha." }, { status: 400 });
  }

  if (
    !safeEqual(body.username.trim(), configuration.username)
    || !safeEqual(body.password, configuration.password)
  ) {
    return NextResponse.json({ error: "Usuário ou senha incorretos." }, { status: 401 });
  }

  const token = await createAdminSessionToken(configuration.username, configuration.secret);
  const response = NextResponse.json({ success: true });
  response.cookies.set(adminSessionCookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: adminSessionDurationSeconds,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(adminSessionCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
