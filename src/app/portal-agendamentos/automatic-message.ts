export const automaticMessageTypes = [
  { key: "after_booking", label: "Pós-agendamento" },
  { key: "confirmation", label: "Confirmação de horário" },
  { key: "after_tan", label: "Pós-bronze" },
] as const;

export type AutomaticMessageKey = (typeof automaticMessageTypes)[number]["key"];
export type AutomaticMessage = { kind: AutomaticMessageKey; content: string; version: number };
export type MessageAppointment = { customerName: string; companionName: string | null; date: string; time: string; services: { name: string }[] };
export type AutomaticMessageStatus = Record<AutomaticMessageKey, boolean>;

export function emptyAutomaticMessageStatus(): AutomaticMessageStatus {
  return { after_booking: false, confirmation: false, after_tan: false };
}

export function isAutomaticMessageStatus(value: unknown): value is AutomaticMessageStatus {
  return typeof value === "object" && value !== null
    && "after_booking" in value && typeof value.after_booking === "boolean"
    && "confirmation" in value && typeof value.confirmation === "boolean"
    && "after_tan" in value && typeof value.after_tan === "boolean";
}

export function formatAfterBookingMessage(template: string, appointment: MessageAppointment): string {
  const placeholders = ["nome", "data", "horario", "protocolo"] as const;
  const missing = placeholders.filter((name) => !template.includes(`{${name}}`));
  if (!template.trim()) throw new Error("Cadastre e salve a mensagem de pós-agendamento em Mensagens automáticas.");
  if (missing.length) throw new Error(`Inclua no modelo os marcadores: ${missing.map((name) => `{${name}}`).join(", ")}.`);
  const unknown = template.match(/\{[^{}\n]+\}/g)?.filter((token) => !placeholders.some((name) => token === `{${name}}`));
  if (unknown?.length) throw new Error(`Marcadores não reconhecidos no modelo: ${[...new Set(unknown)].join(", ")}.`);
  if (!appointment.customerName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(appointment.date)
    || !/^\d{2}:\d{2}$/.test(appointment.time) || !appointment.services.length || appointment.services.some((service) => !service.name.trim())) {
    throw new Error("Não foi possível identificar todos os dados do agendamento para a mensagem.");
  }
  const values = {
    nome: appointment.companionName ? `${appointment.customerName} e ${appointment.companionName}` : appointment.customerName,
    data: appointment.date.split("-").reverse().join("/"),
    horario: appointment.time,
    protocolo: appointment.services.map((service) => service.name).join(", "),
  };
  return template.replace(/\{(nome|data|horario|protocolo)\}/g, (_match, key: keyof typeof values) => values[key]);
}

export function formatAutomaticMessage(template: string, appointment: MessageAppointment, kind: AutomaticMessageKey): string {
  if (kind === "after_booking") return formatAfterBookingMessage(template, appointment);
  if (!template.trim()) throw new Error("Cadastre e salve esta mensagem em Mensagens automáticas.");
  if (!template.includes("{nome}")) throw new Error("Inclua o marcador {nome} no modelo para personalizar a mensagem.");
  if (!appointment.customerName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(appointment.date)
    || !/^\d{2}:\d{2}$/.test(appointment.time) || !appointment.services.length || appointment.services.some((service) => !service.name.trim())) {
    throw new Error("Não foi possível identificar todos os dados do agendamento para a mensagem.");
  }
  const values = {
    nome: appointment.companionName ? `${appointment.customerName} e ${appointment.companionName}` : appointment.customerName,
    data: appointment.date.split("-").reverse().join("/"),
    horario: appointment.time,
    protocolo: appointment.services.map((service) => service.name).join(", "),
  };
  const unknown = template.match(/\{[^{}\n]+\}/g)?.filter((token) => !Object.hasOwn(values, token.slice(1, -1)));
  if (unknown?.length) throw new Error(`Marcadores não reconhecidos no modelo: ${[...new Set(unknown)].join(", ")}.`);
  return template.replace(/\{(nome|data|horario|protocolo)\}/g, (_match, key: keyof typeof values) => values[key]);
}

export function isAutomaticMessageKey(value: unknown): value is AutomaticMessageKey {
  return automaticMessageTypes.some((item) => item.key === value);
}

export function emptyAutomaticMessages(): Record<AutomaticMessageKey, AutomaticMessage> {
  return {
    after_booking: { kind: "after_booking", content: "", version: 0 },
    confirmation: { kind: "confirmation", content: "", version: 0 },
    after_tan: { kind: "after_tan", content: "", version: 0 },
  };
}
