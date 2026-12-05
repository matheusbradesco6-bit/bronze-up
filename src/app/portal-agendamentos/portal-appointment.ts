import type { SkinType } from "./portal-client";
import type { PackageSession } from "./portal-package-session";
import type { AutomaticMessageStatus } from "./automatic-message";

export type PortalAppointment = {
  id: string;
  customerName: string;
  companionName?: string | null;
  depositCents?: number | null;
  date: string;
  time: string;
  durationMinutes: number;
  moonBath: boolean | null;
  services: { id: string; name: string }[];
  notes?: string;
  packageSession?: PackageSession | null;
  messageStatus?: AutomaticMessageStatus;
};

export type PortalAppointmentDetail = PortalAppointment & {
  clientId?: string | null;
  simulatedClientId?: string;
  phone: string;
  email: string;
  birthDate: string | null;
  skinType?: SkinType | null;
  notes: string;
  depositCents: number | null;
  companion?: { name: string; phone: string; email: string; birthDate: string | null } | null;
};

export type Machine = "sunray" | "fiorini";

export function appointmentCustomerNames(appointment: PortalAppointment) {
  return appointment.companionName ? `${appointment.customerName} e ${appointment.companionName}` : appointment.customerName;
}

export function appointmentDepositText(cents: number) {
  return `A cliente deu ${(cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} em sinal`;
}

export function appointmentMachines(appointment: PortalAppointment): Machine[] {
  const names = appointment.services.map((service) => service.name.toLocaleLowerCase("pt-BR"));
  const machines: Machine[] = [];
  if (names.some((name) => name.includes("sunray"))) machines.push("sunray");
  if (names.some((name) => name.includes("fiorini"))) machines.push("fiorini");
  return machines;
}

export function localDateString(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function endTime(time: string, duration: number) {
  const [hours, minutes] = time.split(":").map(Number);
  const end = hours * 60 + minutes + duration;
  return `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}${end >= 1440 ? " (+1 dia)" : ""}`;
}
