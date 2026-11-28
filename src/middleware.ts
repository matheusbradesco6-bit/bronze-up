import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { adminSessionCookieName, isAdminSessionTokenValid } from "@/lib/admin-session";
import { portalSessionCookieName, isPortalSessionTokenValid } from "@/lib/portal-session";

export async function middleware(request: NextRequest) {
  const supabaseResponse = updateSession(request);
  const pathname = request.nextUrl.pathname;
  const isAdminPage = pathname === "/administracao/painel" || pathname.startsWith("/administracao/painel/");
  const isAdminAgendaApi = pathname === "/api/agenda";
  const isPortalPage = pathname === "/portal-agendamentos" || pathname.startsWith("/portal-agendamentos/");
  const isPortalApi = pathname.startsWith("/api/portal-");

  if ((isPortalPage || isPortalApi) && !await isPortalSessionTokenValid(request.cookies.get(portalSessionCookieName)?.value)) {
    if (isPortalApi) return NextResponse.json({ error: "Autenticação do portal necessária." }, { status: 401 });
    return NextResponse.redirect(new URL("/acesso-portal", request.url));
  }
  const hasAdminSession = await isAdminSessionTokenValid(request.cookies.get(adminSessionCookieName)?.value);

  if ((isAdminPage || isAdminAgendaApi) && !hasAdminSession) {
    if (isAdminAgendaApi) {
      return NextResponse.json({ error: "Autenticação administrativa necessária." }, { status: 401 });
    }

    return NextResponse.redirect(new URL("/administracao", request.url));
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images/).*)"],
};