export type CalendarImportService = { id: string; name: string };

export type CalendarImportCandidate =
  | { status: "suggested"; customerName: string; service: CalendarImportService }
  | { status: "review"; reason: "missing_title" | "service_not_found" | "ambiguous_service" | "missing_customer" };

function normalize(value: string) {
  return value.normalize("NFC").toLocaleLowerCase("pt-BR");
}

function isWordCharacter(value: string | undefined) {
  return value !== undefined && /[\p{L}\p{N}]/u.test(value);
}

export function suggestCalendarImport(title: string, services: CalendarImportService[]): CalendarImportCandidate {
  const trimmed = title.trim().normalize("NFC");
  if (!trimmed) return { status: "review", reason: "missing_title" };

  const normalizedTitle = normalize(trimmed);
  if (normalizedTitle.length !== trimmed.length) return { status: "review", reason: "ambiguous_service" };
  const matches = services.flatMap((service) => {
    const name = normalize(service.name.trim());
    if (!name) return [];
    const occurrences: { service: CalendarImportService; index: number; length: number }[] = [];
    for (let index = normalizedTitle.indexOf(name); index >= 0; index = normalizedTitle.indexOf(name, index + 1)) {
      if (!isWordCharacter(normalizedTitle[index - 1]) && !isWordCharacter(normalizedTitle[index + name.length])) {
        occurrences.push({ service, index, length: name.length });
      }
    }
    return occurrences;
  });

  if (matches.length === 0) return { status: "review", reason: "service_not_found" };
  if (matches.length > 1) return { status: "review", reason: "ambiguous_service" };

  const match = matches[0];
  const customerName = trimmed.slice(0, match.index).replace(/[\s(:–—-]+$/u, "").trim();
  const remainder = trimmed.slice(match.index + match.length).replace(/^[\s):–—-]+/u, "").trim();
  if (!customerName) return { status: "review", reason: "missing_customer" };
  if (remainder) return { status: "review", reason: "ambiguous_service" };
  return { status: "suggested", customerName, service: match.service };
}

export type CalendarImportTiming =
  | { status: "valid"; date: string; time: string; durationMinutes: number }
  | { status: "review"; reason: "all_day_or_missing_time" | "invalid_time" | "unsupported_duration" | "unsupported_start_time" };

function parseCalendarDateTime(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute, second, , offset] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)
    || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59
    || (offset.toUpperCase() !== "Z" && (Number(offset.slice(1, 3)) > 23 || Number(offset.slice(4, 6)) > 59))) {
    return null;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function getCalendarImportTiming(start: string | null | undefined, end: string | null | undefined): CalendarImportTiming {
  if (!start || !end || /^\d{4}-\d{2}-\d{2}$/.test(start) || /^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return { status: "review", reason: "all_day_or_missing_time" };
  }
  const startTimestamp = parseCalendarDateTime(start);
  const endTimestamp = parseCalendarDateTime(end);
  if (startTimestamp === null || endTimestamp === null) return { status: "review", reason: "invalid_time" };
  const durationMinutes = (endTimestamp - startTimestamp) / 60000;
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440) {
    return { status: "review", reason: "unsupported_duration" };
  }

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(startTimestamp).map(({ type, value }) => [type, value]));
  if (Number(parts.minute) % 15 !== 0 || parts.second !== "00" || startTimestamp % 1000 !== 0) {
    return { status: "review", reason: "unsupported_start_time" };
  }
  return {
    status: "valid",
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
    durationMinutes,
  };
}

export function findCalendarImportClient(name: string, clients: { id: string; name: string }[]) {
  const matches = clients.filter((client) => normalize(client.name.trim()) === normalize(name.trim()));
  if (matches.length === 0) return { status: "new" as const };
  if (matches.length > 1) return { status: "review" as const };
  return { status: "matched" as const, id: matches[0].id };
}
