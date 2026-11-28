import { siteConfig } from "@/data/site-content";
import { createAppointment, listAvailableSlots } from "@/lib/whatsapp/appointments";

type IncomingMessageContext = {
  customerName?: string;
  customerPhone: string;
  text: string;
};

type OutgoingDecision = {
  body: string;
};

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parseStructuredBooking(text: string) {
  const name = text.match(/nome\s*:\s*(.+)/i)?.[1]?.trim();
  const service = text.match(/servi[cç]o\s*:\s*(.+)/i)?.[1]?.trim();
  const date = text.match(/data\s*:\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1]?.trim();
  const time = text.match(/hor[aá]rio\s*:\s*(\d{2}:\d{2})/i)?.[1]?.trim();

  if (!name || !service || !date || !time) {
    return null;
  }

  return { name, service, date, time };
}

export async function buildWhatsAppReply(context: IncomingMessageContext): Promise<OutgoingDecision> {
  const normalizedText = normalizeText(context.text);
  const bookingPayload = parseStructuredBooking(context.text);

  if (bookingPayload) {
    const bookingResult = await createAppointment({
      customerName: bookingPayload.name,
      customerPhone: context.customerPhone,
      service: bookingPayload.service,
      date: bookingPayload.date,
      time: bookingPayload.time,
    });

    if (!bookingResult.ok) {
      return {
        body: `${bookingResult.error}\n\nEnvie assim:\nNome: Seu nome\nServiço: Fita ou bronze natural\nData: DD/MM/AAAA\nHorário: HH:mm`,
      };
    }

    const appointment = bookingResult.appointment;
    return {
      body: [
        `Perfeito, ${appointment.customerName}. Seu agendamento foi confirmado.`,
        `Serviço: ${appointment.service}`,
        `Data: ${appointment.date.split("-").reverse().join("/")}`,
        `Horário: ${appointment.time}`,
        "Se precisar reagendar, responda com REAGENDAR.",
      ].join("\n"),
    };
  }

  if (normalizedText.includes("disponibilidade") || normalizedText.includes("horario") || normalizedText.includes("horário livre")) {
    const dateMatch = context.text.match(/(\d{2}\/\d{2}\/\d{4})/);

    if (!dateMatch) {
      return { body: "Me envie a data desejada no formato DD/MM/AAAA para eu consultar os horários disponíveis." };
    }

    const availableSlots = await listAvailableSlots(dateMatch[1]);

    if (!availableSlots.ok) {
      return { body: availableSlots.error };
    }

    return {
      body: availableSlots.slots.length
        ? `Os horários disponíveis em ${dateMatch[1]} são: ${availableSlots.slots.join(", ")}. Se quiser confirmar, envie:\nNome: Seu nome\nServiço: Bronze desejado\nData: ${dateMatch[1]}\nHorário: HH:mm`
        : `No momento não há horários livres em ${dateMatch[1]}. Se quiser, me envie outra data no formato DD/MM/AAAA.`,
    };
  }

  if (normalizedText.includes("preco") || normalizedText.includes("preço") || normalizedText.includes("valor")) {
    return {
      body: "Posso te passar os valores atualizados e te ajudar a escolher o melhor protocolo. Me diga qual serviço você quer ou responda AGENDAR para seguir direto com o agendamento.",
    };
  }

  if (normalizedText.includes("local") || normalizedText.includes("endereco") || normalizedText.includes("endereço") || normalizedText.includes("onde fica")) {
    return {
      body: `Estamos em ${siteConfig.address.replace(/\n+/g, " ")}\nMapa: ${siteConfig.mapsUrl}`,
    };
  }

  if (normalizedText.includes("agendar") || normalizedText.includes("marcar") || normalizedText.includes("quero um horario") || normalizedText.includes("quero um horário")) {
    return {
      body: [
        `Vamos agendar${context.customerName ? `, ${context.customerName}` : ""}.`,
        "Me envie a mensagem neste formato:",
        "Nome: Seu nome",
        "Serviço: Fita, bronze natural ou outro protocolo",
        "Data: DD/MM/AAAA",
        "Horário: HH:mm",
      ].join("\n"),
    };
  }

  if (normalizedText.includes("humano") || normalizedText.includes("atendente")) {
    return {
      body: "Vou sinalizar seu atendimento para a equipe. Se preferir adiantar, envie nome, serviço e melhor horário para contato.",
    };
  }

  return {
    body: [
      "Olá. Eu sou o assistente da Bronze Up e posso te ajudar com informações e agendamentos.",
      "Responda com uma destas opções:",
      "1. AGENDAR",
      "2. DISPONIBILIDADE + data",
      "3. PREÇO",
      "4. LOCALIZAÇÃO",
      "5. ATENDENTE",
    ].join("\n"),
  };
}