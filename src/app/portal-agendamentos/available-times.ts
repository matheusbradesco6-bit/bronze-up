import { appointmentMachines, type Machine, type PortalAppointment } from "./portal-appointment";
import type { PortalBlock } from "./portal-block";

type Availability = { sunray: string[]; fiorini: string[]; unidentified: boolean };

function minuteTimestamp(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Data ou horário inválido na agenda.");
  const timestamp = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 16) !== value) {
    throw new Error("Data ou horário inválido na agenda.");
  }
  return timestamp;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function validAvailabilityAppointments(appointments: unknown): appointments is PortalAppointment[] {
  return Array.isArray(appointments)
    && appointments.every((item: unknown) => isRecord(item)
      && typeof item.id === "string" && typeof item.customerName === "string"
      && typeof item.date === "string" && typeof item.time === "string"
      && typeof item.durationMinutes === "number" && Number.isInteger(item.durationMinutes) && item.durationMinutes > 0 && item.durationMinutes <= 1440
      && (item.moonBath === null || typeof item.moonBath === "boolean")
      && Array.isArray(item.services) && item.services.every((service: unknown) => isRecord(service) && typeof service.id === "string" && typeof service.name === "string"));
}

export function validAvailabilityBlocks(blocks: unknown): blocks is Pick<PortalBlock, "start" | "end">[] {
  return Array.isArray(blocks)
    && blocks.every((block: unknown) => isRecord(block) && typeof block.start === "string" && typeof block.end === "string");
}

export async function fetchAvailabilityData(signal: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  const timeout = setTimeout(abort, 15000);

  async function fetchData(url: string): Promise<unknown> {
    const response = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("Não foi possível consultar a agenda e os bloqueios.");
    return response.json();
  }

  try {
    const [appointmentsData, blocksData] = await Promise.all([
      fetchData("/api/portal-agendamentos"),
      fetchData("/api/portal-bloqueios"),
    ]);
    if (!isRecord(appointmentsData) || !isRecord(blocksData)
      || !validAvailabilityAppointments(appointmentsData.appointments) || !validAvailabilityBlocks(blocksData.blocks)) {
      throw new Error("Os dados da agenda ou dos bloqueios são inválidos.");
    }
    return { appointments: appointmentsData.appointments, blocks: blocksData.blocks };
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", abort);
    controller.abort();
  }
}

export function excludePastTimes(date: string, availability: Availability, now: Date): Availability {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now);
  const [hours, minutes, seconds] = time.split(":").map(Number);
  const currentMinute = hours * 60 + minutes + seconds / 60;
  const future = (slot: string) => {
    const [hour, minute] = slot.split(":").map(Number);
    return date > today || (date === today && hour * 60 + minute > currentMinute);
  };
  return { ...availability, sunray: availability.sunray.filter(future), fiorini: availability.fiorini.filter(future) };
}

function busyIntervals(appointments: PortalAppointment[], blocks: Pick<PortalBlock, "start" | "end">[]) {
  const busyAppointments = appointments.map((appointment) => {
    const start = minuteTimestamp(`${appointment.date}T${appointment.time}`);
    return { start, end: start + appointment.durationMinutes * 60000, machines: appointmentMachines(appointment) };
  });
  const busyBlocks = blocks.map((block) => {
    const start = minuteTimestamp(block.start);
    const end = minuteTimestamp(block.end);
    if (end <= start) throw new Error("Bloqueio inválido na agenda.");
    return { start, end };
  });
  return { busyAppointments, busyBlocks };
}

export function calculateAvailableTimes(date: string, appointments: PortalAppointment[], blocks: Pick<PortalBlock, "start" | "end">[], moonBath: boolean, now: Date): Availability {
  const dayStart = minuteTimestamp(`${date}T00:00`);
  const duration = moonBath ? 90 : 60;
  const { busyAppointments, busyBlocks } = busyIntervals(appointments, blocks);
  const starts: number[] = [];
  for (let start = 9 * 60; start + duration <= 12 * 60; start += duration) starts.push(start);
  for (let start = 13 * 60; start <= 18 * 60; start += duration) starts.push(start);

  const availableFor = (machine: Machine) => starts.filter((start) => {
    const startAt = dayStart + start * 60000;
    const endAt = startAt + duration * 60000;
    const overlaps = (interval: { start: number; end: number }) => interval.start < endAt && interval.end > startAt;
    return !busyBlocks.some(overlaps) && !busyAppointments.some((item) => (!item.machines.length || item.machines.includes(machine)) && overlaps(item));
  }).map((start) => `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`);

  return excludePastTimes(date, {
    fiorini: availableFor("fiorini"),
    sunray: availableFor("sunray"),
    unidentified: busyAppointments.some((item) => item.machines.length === 0 && item.start < dayStart + 86400000 && item.end > dayStart),
  }, now);
}

export function calculateAgendaSuggestions(date: string, appointments: PortalAppointment[], blocks: Pick<PortalBlock, "start" | "end">[], moonBath: boolean, now: Date): Availability {
  const dayStart = minuteTimestamp(`${date}T00:00`);
  const duration = moonBath ? 90 : 75;
  const { busyAppointments, busyBlocks } = busyIntervals(appointments, blocks);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now);
  const [hours, minutes, seconds] = time.split(":").map(Number);
  const currentMinute = hours * 60 + minutes + seconds / 60;

  const availableFor = (machine: Machine) => {
    const result: string[] = [];
    if (date < today) return result;
    const busy = [
      { start: dayStart + 12 * 60 * 60000, end: dayStart + 13 * 60 * 60000 },
      ...busyBlocks,
      ...busyAppointments.filter((item) => !item.machines.length || item.machines.includes(machine)),
    ];
    let start = 9 * 60;
    if (date === today) start = Math.max(start, (Math.floor(currentMinute / 15) + 1) * 15);
    while (start <= 18 * 60 && start + duration <= 19 * 60 + 30) {
      const startAt = dayStart + start * 60000;
      const endAt = startAt + duration * 60000;
      const conflicts = busy.filter((item) => item.start < endAt && item.end > startAt);
      if (conflicts.length) {
        start = Math.max(start + 15, Math.ceil((Math.max(...conflicts.map((item) => item.end)) - dayStart) / 900000) * 15);
        continue;
      }
      result.push(`${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`);
      start += duration;
    }
    return result;
  };
  return {
    sunray: availableFor("sunray"),
    fiorini: availableFor("fiorini"),
    unidentified: busyAppointments.some((item) => item.machines.length === 0 && item.start < dayStart + 86400000 && item.end > dayStart),
  };
}
