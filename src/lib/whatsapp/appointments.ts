import { getDatabaseClient } from "@/lib/database";
import { createCalendarAppointmentEvent, listBusySlotsForDate } from "@/lib/google-calendar";

export type AppointmentRequest = {
  customerName: string;
  customerPhone: string;
  service: string;
  date: string;
  time: string;
};

export type AppointmentRecord = AppointmentRequest & {
  id: string;
  createdAt: string;
  status: "confirmed";
};

const businessHoursByWeekday: Record<number, string[]> = {
  0: [],
  1: ["09:00", "11:00", "14:00", "16:00", "18:00"],
  2: ["09:00", "11:00", "14:00", "16:00", "18:00"],
  3: ["09:00", "11:00", "14:00", "16:00", "18:00"],
  4: ["09:00", "11:00", "14:00", "16:00", "18:00"],
  5: ["09:00", "11:00", "14:00", "16:00", "18:00"],
  6: ["09:00", "10:00", "12:00"],
};

type AppointmentRow = {
  id: string;
  customer_name: string;
  customer_phone: string;
  service: string;
  appointment_date: string;
  appointment_time: string;
  google_calendar_event_id: string | null;
  created_at: string | Date;
  status: "confirmed";
};

function normalizeDateInput(value: string) {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);

  if (!match) {
    return null;
  }

  const [, day, month, year] = match;
  const isoDate = `${year}-${month}-${day}`;
  const date = new Date(`${isoDate}T12:00:00-03:00`);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return isoDate;
}

function normalizeTimeInput(value: string) {
  const match = value.trim().match(/^(\d{2}):(\d{2})$/);

  if (!match) {
    return null;
  }

  const [, hour, minute] = match;
  const normalized = `${hour}:${minute}`;

  return normalized;
}

function buildAppointmentKey(date: string, time: string) {
  return `${date}T${time}`;
}

function mapAppointmentRow(row: AppointmentRow): AppointmentRecord {
  return {
    id: row.id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    service: row.service,
    date: row.appointment_date,
    time: row.appointment_time.slice(0, 5),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
    status: row.status,
  };
}

function getAllowedTimes(date: string) {
  const weekday = new Date(`${date}T12:00:00-03:00`).getDay();
  return businessHoursByWeekday[weekday] ?? [];
}

async function ensureAppointmentsTable() {
  const sql = getDatabaseClient();

  if (!sql) {
    return null;
  }

  await sql`
    create table if not exists whatsapp_appointments (
      id text primary key,
      customer_name text not null,
      customer_phone text not null,
      service text not null,
      appointment_date date not null,
      appointment_time time not null,
      google_calendar_event_id text,
      status text not null check (status in ('confirmed')),
      created_at timestamptz not null default now(),
      unique (appointment_date, appointment_time)
    )
  `;

  await sql`
    alter table whatsapp_appointments
    add column if not exists google_calendar_event_id text
  `;

  return sql;
}

async function getUnavailableTimeSet(sql: NonNullable<ReturnType<typeof getDatabaseClient>>, normalizedDate: string) {
  const allowedTimes = getAllowedTimes(normalizedDate);
  const appointmentRows = await sql<AppointmentRow[]>`
    select id, customer_name, customer_phone, service, appointment_date, appointment_time, google_calendar_event_id, created_at, status
    from whatsapp_appointments
    where appointment_date = ${normalizedDate}
  `;
  const occupiedTimes = new Set(appointmentRows.map((appointment) => appointment.appointment_time.slice(0, 5)));
  const busyCalendarSlots = await listBusySlotsForDate(normalizedDate, allowedTimes);

  for (const busyTime of busyCalendarSlots) {
    occupiedTimes.add(busyTime);
  }

  return { allowedTimes, occupiedTimes };
}

export async function listAvailableSlots(dateInput: string) {
  const normalizedDate = normalizeDateInput(dateInput);

  if (!normalizedDate) {
    return { ok: false as const, error: "Use a data no formato DD/MM/AAAA." };
  }

  const sql = await ensureAppointmentsTable();

  if (!sql) {
    return { ok: false as const, error: "Configure SUPABASE_DB_URL ou DATABASE_URL para usar a agenda." };
  }

  const { allowedTimes, occupiedTimes } = await getUnavailableTimeSet(sql, normalizedDate);
  const availableTimes = allowedTimes.filter((time) => !occupiedTimes.has(time));

  return {
    ok: true as const,
    date: normalizedDate,
    slots: availableTimes,
  };
}

export async function createAppointment(request: AppointmentRequest) {
  const normalizedDate = normalizeDateInput(request.date);
  const normalizedTime = normalizeTimeInput(request.time);

  if (!normalizedDate) {
    return { ok: false as const, error: "Data inválida. Use DD/MM/AAAA." };
  }

  if (!normalizedTime) {
    return { ok: false as const, error: "Horário inválido. Use HH:mm." };
  }

  const allowedTimes = getAllowedTimes(normalizedDate);

  if (!allowedTimes.includes(normalizedTime)) {
    return { ok: false as const, error: "Esse horário não está disponível." };
  }

  const sql = await ensureAppointmentsTable();

  if (!sql) {
    return { ok: false as const, error: "Configure SUPABASE_DB_URL ou DATABASE_URL para usar a agenda." };
  }

  const { occupiedTimes } = await getUnavailableTimeSet(sql, normalizedDate);

  if (occupiedTimes.has(normalizedTime)) {
    return { ok: false as const, error: "Esse horário não está disponível." };
  }

  const appointment: AppointmentRecord = {
    id: buildAppointmentKey(normalizedDate, normalizedTime),
    createdAt: new Date().toISOString(),
    status: "confirmed",
    customerName: request.customerName.trim(),
    customerPhone: request.customerPhone.trim(),
    service: request.service.trim(),
    date: normalizedDate,
    time: normalizedTime,
  };

  try {
    const insertedAppointment = await sql.begin(async (transaction) => {
      const insertedRows = await transaction<AppointmentRow[]>`
        insert into whatsapp_appointments (
          id,
          customer_name,
          customer_phone,
          service,
          appointment_date,
          appointment_time,
          status,
          created_at
        )
        values (
          ${appointment.id},
          ${appointment.customerName},
          ${appointment.customerPhone},
          ${appointment.service},
          ${appointment.date},
          ${appointment.time},
          ${appointment.status},
          ${appointment.createdAt}
        )
        returning id, customer_name, customer_phone, service, appointment_date, appointment_time, google_calendar_event_id, created_at, status
      `;

      const insertedRow = insertedRows[0];
      const calendarEventId = await createCalendarAppointmentEvent({
        customerName: appointment.customerName,
        customerPhone: appointment.customerPhone,
        service: appointment.service,
        date: appointment.date,
        time: appointment.time,
      });

      if (calendarEventId) {
        const updatedRows = await transaction<AppointmentRow[]>`
          update whatsapp_appointments
          set google_calendar_event_id = ${calendarEventId}
          where id = ${appointment.id}
          returning id, customer_name, customer_phone, service, appointment_date, appointment_time, google_calendar_event_id, created_at, status
        `;

        return updatedRows[0];
      }

      return insertedRow;
    });

    return { ok: true as const, appointment: mapAppointmentRow(insertedAppointment) };
  } catch (error) {
    if (error instanceof Error && /duplicate key|unique/i.test(error.message)) {
      return { ok: false as const, error: "Esse horário não está disponível." };
    }

    throw error;
  }
}

export async function listAppointments() {
  const sql = await ensureAppointmentsTable();

  if (!sql) {
    return [];
  }

  const appointmentRows = await sql<AppointmentRow[]>`
    select id, customer_name, customer_phone, service, appointment_date, appointment_time, google_calendar_event_id, created_at, status
    from whatsapp_appointments
    order by appointment_date asc, appointment_time asc
  `;

  return appointmentRows.map(mapAppointmentRow);
}