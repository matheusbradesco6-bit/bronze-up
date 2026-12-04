export type SkinType = "branca" | "parda" | "negra";

export type PortalClient = {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  birthDate: string | null;
  notes: string;
  skinType?: SkinType | null;
  legacyAppointmentId?: string;
  lastVisitDate?: string;
};

export type ClientAppointment = {
  id: string;
  date: string;
  time: string;
  durationMinutes: number;
  moonBath: boolean | null;
  depositCents: number | null;
  otherParticipant: string | null;
  services: { id: string; name: string }[];
  notes: string;
  packageSession?: import("./portal-package-session").PackageSession | null;
};

export function matchesClientSearch(client: PortalClient, query: string) {
  const text = query.trim().toLocaleLowerCase("pt-BR");
  const digits = query.replace(/\D/g, "");
  return client.name.trim().toLocaleLowerCase("pt-BR").startsWith(text)
    || (digits.length >= 3 && client.phone.replace(/\D/g, "").includes(digits));
}

export function lastCompletedAppointment(appointments: ClientAppointment[], now: Date): ClientAppointment | null {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  const current = Date.parse(`${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}:${part("second")}Z`);
  const completed = appointments.map((item) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !/^\d{2}:\d{2}$/.test(item.time)
      || !Number.isInteger(item.durationMinutes) || item.durationMinutes < 1 || item.durationMinutes > 1440
      || !Array.isArray(item.services) || !item.services.every((service) => typeof service.name === "string")
      || (item.moonBath !== null && typeof item.moonBath !== "boolean")) throw new Error("Histórico de atendimentos inválido.");
    const start = Date.parse(`${item.date}T${item.time}:00Z`);
    if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 16) !== `${item.date}T${item.time}`) throw new Error("Histórico de atendimentos inválido.");
    return { item, start };
  }).filter(({ item, start }) => start + item.durationMinutes * 60000 <= current)
    .sort((a, b) => b.start - a.start);
  return completed[0]?.item ?? null;
}

export function simulatedClientProfiles(appointments: import("./portal-appointment").PortalAppointmentDetail[]) {
  const profiles = new Map<string, { client: PortalClient; appointments: ClientAppointment[] }>();
  for (const appointment of appointments) {
    const participants = [
      { name: appointment.customerName, phone: appointment.phone, email: appointment.email, birthDate: appointment.birthDate, notes: appointment.notes, skinType: appointment.skinType ?? null },
      ...(appointment.companion ? [{ ...appointment.companion, notes: "", skinType: null }] : []),
    ];
    participants.forEach((participant, index) => {
      const phone = participant.phone.replace(/\D/g, "");
      const id = index === 0 && appointment.simulatedClientId ? appointment.simulatedClientId : phone ? `telefone-${phone}` : `${appointment.id}-${index}`;
      const profile = profiles.get(id) ?? { client: { id, code: "Simulado", ...participant }, appointments: [] };
      if (participant.skinType) profile.client.skinType = participant.skinType;
      if (!profile.appointments.some((entry) => entry.id === appointment.id)) {
        profile.appointments.push({
          id: appointment.id, date: appointment.date, time: appointment.time,
          durationMinutes: appointment.durationMinutes, moonBath: appointment.moonBath,
          depositCents: appointment.depositCents,
          otherParticipant: index === 0 ? appointment.companion?.name ?? null : appointment.customerName,
          services: appointment.services, notes: appointment.notes, packageSession: index === 0 ? appointment.packageSession : null,
        });
      }
      profiles.set(id, profile);
    });
  }
  return [...profiles.values()];
}

export function validClientFields(value: unknown): value is Omit<PortalClient, "id" | "code"> {
  if (typeof value !== "object" || value === null
    || !("name" in value) || typeof value.name !== "string" || !value.name.trim() || value.name.trim().length > 120
    || !("phone" in value) || typeof value.phone !== "string" || value.phone.length > 40 || (value.phone.trim() !== "" && !/\d/.test(value.phone))
    || !("email" in value) || typeof value.email !== "string" || value.email.length > 254 || (value.email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email))
    || !("notes" in value) || typeof value.notes !== "string" || value.notes.length > 2000
    || !("birthDate" in value) || !(value.birthDate === null || typeof value.birthDate === "string")) return false;
  if ("skinType" in value && value.skinType !== null && value.skinType !== "branca" && value.skinType !== "parda" && value.skinType !== "negra") return false;
  if (value.birthDate !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value.birthDate) || value.birthDate < "0001-01-01") return false;
    const parsed = new Date(`${value.birthDate}T00:00:00Z`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.birthDate || value.birthDate > today) return false;
  }
  return true;
}
