import { NextResponse } from "next/server";
import { google } from "googleapis";
import { getCalendarConfig } from "@/lib/google-calendar";

export type AgendaEvent = {
  id: string;
  title: string;
  start: string; // ISO
  end: string;   // ISO
  description?: string;
  status?: string;
};

export async function GET(request: Request) {
  const config = getCalendarConfig();

  if (!config) {
    return NextResponse.json(
      { error: "Google Calendar não configurado. Preencha as variáveis GOOGLE_CALENDAR_* no .env.local." },
      { status: 503 },
    );
  }

  try {
    const auth = new google.auth.JWT({
      email: config.serviceAccountEmail,
      key: config.privateKey,
      scopes: ["https://www.googleapis.com/auth/calendar.readonly"],
    });

    const calendar = google.calendar({ version: "v3", auth });

    const now = new Date();
    const requestUrl = new URL(request.url);
    const requestedMonth = requestUrl.searchParams.get("month");
    const historyMode = requestUrl.searchParams.get("history");
    const includeHistory = historyMode === "true" || historyMode === "all";
    const includeAllHistory = historyMode === "all";
    if (requestedMonth && !/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/.test(requestedMonth)) {
      return NextResponse.json({ error: "Informe o mês no formato AAAA-MM." }, { status: 400 });
    }

    const [requestedYear, requestedMonthNumber] = (requestedMonth ?? "").split("-").map(Number);
    const timeMin = requestedMonth
      ? includeAllHistory
        ? new Date(Date.UTC(1970, 0, 1)).toISOString()
        : new Date(Date.UTC(
          requestedYear,
          requestedMonthNumber - 1 - (includeHistory ? 24 : 0),
          0,
        )).toISOString()
      : includeHistory
      ? includeAllHistory
        ? new Date(1970, 0, 1).toISOString()
        : new Date(now.getFullYear() - 2, now.getMonth(), now.getDate()).toISOString()
      : new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const timeMax = requestedMonth
      ? includeAllHistory
        ? new Date(Date.UTC(requestedYear, requestedMonthNumber - 1, 1)).toISOString()
        : new Date(Date.UTC(requestedYear, requestedMonthNumber, 2)).toISOString()
      : new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59).toISOString();

    const listParams = {
      calendarId: config.calendarId,
      timeMin,
      timeMax,
      singleEvents: true,
      orderBy: "startTime" as const,
      maxResults: 2500,
      timeZone: config.timeZone,
    };
    let response = await calendar.events.list(listParams);
    const items = [...(response.data.items ?? [])];
    while (response.data.nextPageToken) {
      response = await calendar.events.list({ ...listParams, pageToken: response.data.nextPageToken });
      items.push(...(response.data.items ?? []));
    }

    const events: AgendaEvent[] = items
      .filter((item) => item.start?.dateTime || item.start?.date)
      .map((item) => ({
        id: item.id ?? crypto.randomUUID(),
        title: item.summary ?? "Agendamento",
        start: item.start?.dateTime ?? item.start?.date ?? "",
        end: item.end?.dateTime ?? item.end?.date ?? "",
        description: item.description ?? undefined,
        status: item.status ?? undefined,
      }));

    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    return NextResponse.json({ error: `Falha ao buscar eventos: ${message}` }, { status: 500 });
  }
}
