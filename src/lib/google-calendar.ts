import { google } from "googleapis";

type CalendarConfig = {
  calendarId: string;
  serviceAccountEmail: string;
  privateKey: string;
  timeZone: string;
  appointmentDurationMinutes: number;
};

export type CalendarAppointmentInput = {
  customerName: string;
  customerPhone: string;
  service: string;
  date: string;
  time: string;
};

export function getCalendarConfig(): CalendarConfig | null {
  const calendarId = process.env.GOOGLE_CALENDAR_ID?.trim();
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  const timeZone = process.env.GOOGLE_CALENDAR_TIME_ZONE?.trim() || "America/Sao_Paulo";
  const appointmentDurationMinutes = Number(process.env.GOOGLE_CALENDAR_APPOINTMENT_DURATION_MINUTES || "60");

  if (!calendarId || !serviceAccountEmail || !privateKey) {
    return null;
  }

  if (
    calendarId === "bronzeup@group.calendar.google.com" ||
    serviceAccountEmail === "bronze-up-calendar@projeto.iam.gserviceaccount.com" ||
    privateKey.includes("SUA_CHAVE") ||
    !privateKey.includes("BEGIN PRIVATE KEY") ||
    !privateKey.includes("END PRIVATE KEY")
  ) {
    return null;
  }

  return {
    calendarId,
    serviceAccountEmail,
    privateKey,
    timeZone,
    appointmentDurationMinutes: Number.isFinite(appointmentDurationMinutes) && appointmentDurationMinutes > 0
      ? appointmentDurationMinutes
      : 60,
  };
}

function buildDateTime(date: string, time: string) {
  return `${date}T${time}:00-03:00`;
}

function addMinutes(dateTime: string, minutes: number) {
  const date = new Date(dateTime);
  date.setMinutes(date.getMinutes() + minutes);
  return date.toISOString();
}

async function getCalendarClient() {
  const config = getCalendarConfig();

  if (!config) {
    return null;
  }

  const auth = new google.auth.JWT({
    email: config.serviceAccountEmail,
    key: config.privateKey,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });

  await auth.authorize();

  return {
    config,
    calendar: google.calendar({ version: "v3", auth }),
  };
}

export async function listBusySlotsForDate(date: string, candidateTimes: string[]) {
  const client = await getCalendarClient();

  if (!client || candidateTimes.length === 0) {
    return new Set<string>();
  }

  const startOfDay = `${date}T00:00:00-03:00`;
  const endOfDay = `${date}T23:59:59-03:00`;

  const response = await client.calendar.freebusy.query({
    requestBody: {
      timeMin: startOfDay,
      timeMax: endOfDay,
      timeZone: client.config.timeZone,
      items: [{ id: client.config.calendarId }],
    },
  });

  const busyRanges = response.data.calendars?.[client.config.calendarId]?.busy ?? [];
  const busySlots = new Set<string>();

  for (const time of candidateTimes) {
    const slotStart = new Date(buildDateTime(date, time));
    const slotEnd = new Date(slotStart.getTime() + client.config.appointmentDurationMinutes * 60 * 1000);

    for (const busyRange of busyRanges) {
      if (!busyRange.start || !busyRange.end) {
        continue;
      }

      const busyStart = new Date(busyRange.start);
      const busyEnd = new Date(busyRange.end);

      if (slotStart < busyEnd && slotEnd > busyStart) {
        busySlots.add(time);
        break;
      }
    }
  }

  return busySlots;
}

export async function createCalendarAppointmentEvent(input: CalendarAppointmentInput) {
  const client = await getCalendarClient();

  if (!client) {
    return null;
  }

  const startDateTime = buildDateTime(input.date, input.time);
  const endDateTime = addMinutes(startDateTime, client.config.appointmentDurationMinutes);

  const response = await client.calendar.events.insert({
    calendarId: client.config.calendarId,
    requestBody: {
      summary: `Bronze Up - ${input.service}`,
      description: [
        `Cliente: ${input.customerName}`,
        `Telefone: ${input.customerPhone}`,
        `Serviço: ${input.service}`,
        "Origem: WhatsApp automático",
      ].join("\n"),
      start: {
        dateTime: startDateTime,
        timeZone: client.config.timeZone,
      },
      end: {
        dateTime: endDateTime,
        timeZone: client.config.timeZone,
      },
    },
  });

  return response.data.id ?? null;
}