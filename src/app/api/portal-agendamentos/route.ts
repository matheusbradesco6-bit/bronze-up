import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import type { PortalAppointment } from "@/app/portal-agendamentos/portal-appointment";
import { nextPackageSession, validPackageSession, type PackageSession } from "@/app/portal-agendamentos/portal-package-session";
import type { PackageItem } from "@/app/portal-agendamentos/portal-package";
import { emptyAutomaticMessageStatus, type AutomaticMessageStatus } from "@/app/portal-agendamentos/automatic-message";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  customer_name: string;
  companion_name?: string | null;
  appointment_date: string;
  appointment_time: string;
  duration_minutes: number;
  moon_bath: boolean | null;
  deposit_cents: number | null;
  services: { id: string; name: string }[];
  notes?: string;
  package_session?: PackageSession | null;
  automatic_message_status?: AutomaticMessageStatus;
};

type BlockConflict = {
  id: string;
  start: string;
  end: string;
  allDay: boolean;
  reason: string;
  seriesId: string | null;
};

type PackageRequest = { packageId: string; enrollmentId: string | null; serviceId: string; number: number };

function isPackageRequest(value: unknown): value is PackageRequest {
  return typeof value === "object" && value !== null
    && "packageId" in value && typeof value.packageId === "string" && validId(value.packageId)
    && "enrollmentId" in value && (value.enrollmentId === null || (typeof value.enrollmentId === "string" && validId(value.enrollmentId)))
    && "serviceId" in value && typeof value.serviceId === "string"
    && "number" in value && typeof value.number === "number" && Number.isInteger(value.number) && value.number >= 1 && value.number <= 1000;
}

function isBlockConflict(value: unknown): value is BlockConflict {
  if (typeof value !== "object" || value === null) return false;
  return "id" in value && typeof value.id === "string" && validId(value.id)
    && "start" in value && typeof value.start === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/.test(value.start)
    && "end" in value && typeof value.end === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}$/.test(value.end)
    && "allDay" in value && typeof value.allDay === "boolean"
    && "reason" in value && typeof value.reason === "string"
    && "seriesId" in value && (value.seriesId === null || typeof value.seriesId === "string");
}

function mapRow(row: Row): PortalAppointment {
  if (row.package_session != null && !validPackageSession(row.package_session)) throw new Error("Sessão de pacote inválida.");
  return { id: row.id, customerName: row.customer_name, companionName: row.companion_name ?? null, date: row.appointment_date, time: row.appointment_time.slice(0, 5), durationMinutes: row.duration_minutes, moonBath: row.moon_bath, depositCents: row.deposit_cents ?? null, services: row.services, notes: row.notes ?? "", packageSession: row.package_session ?? null, messageStatus: row.automatic_message_status ?? emptyAutomaticMessageStatus() };
}

const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

function validBirthDate(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01") return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value && value <= today;
}

export async function GET(request: Request) {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (id !== null) {
      if (!validId(id)) return NextResponse.json({ error: "Agendamento inválido." }, { status: 400 });
      const [row] = await sql<(Row & { client_id: string | null; customer_phone: string; customer_email: string; customer_birth_date: string | null; skin_type: string | null; notes: string; companion_phone: string | null; companion_email: string | null; companion_birth_date: string | null; deposit_cents: number | null })[]>`
        select a.id, a.client_id, coalesce(c.name, a.customer_name) as customer_name, companion.name as companion_name, companion.phone as companion_phone, companion.email as companion_email, companion.birth_date::text as companion_birth_date, a.appointment_date::text, a.appointment_time::text, a.duration_minutes, a.moon_bath, a.deposit_cents, a.services, a.package_session, a.automatic_message_status,
          coalesce(c.phone, a.customer_phone) as customer_phone, coalesce(c.email, a.customer_email) as customer_email,
          (case when c.id is not null then c.birth_date else a.customer_birth_date end)::text as customer_birth_date, c.skin_type, a.notes
        from public.portal_appointments a left join public.portal_clients c on c.id = a.client_id
        left join public.portal_clients companion on companion.id = a.companion_client_id where a.id = ${id}`;
      if (!row) return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
      return NextResponse.json({ appointment: { ...mapRow(row), clientId: row.client_id, phone: row.customer_phone, email: row.customer_email, birthDate: row.customer_birth_date, skinType: row.skin_type ?? null, notes: row.notes, depositCents: row.deposit_cents, companion: row.companion_name !== null && row.companion_name !== undefined ? { name: row.companion_name, phone: row.companion_phone, email: row.companion_email, birthDate: row.companion_birth_date } : null } }, { headers: { "Cache-Control": "no-store" } });
    }
    const rows = await sql<Row[]>`select a.id, a.customer_name, companion.name as companion_name, a.appointment_date::text, a.appointment_time::text, a.duration_minutes, a.moon_bath, a.deposit_cents, a.services, a.notes, a.package_session, a.automatic_message_status from public.portal_appointments a left join public.portal_clients companion on companion.id = a.companion_client_id order by a.appointment_date, a.appointment_time, a.id`;
    return NextResponse.json({ appointments: rows.map(mapRow) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Falha ao carregar agendamentos do portal:", error);
    return NextResponse.json({ error: "Não foi possível carregar os agendamentos." }, { status: 500 });
  }
}

async function save(request: Request, editing: boolean) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Dados do agendamento inválidos." }, { status: 400 });
  }
  if (typeof body !== "object" || body === null || !("customerName" in body) || !("date" in body) || !("time" in body) || !("durationMinutes" in body) || !("serviceIds" in body)
    || typeof body.customerName !== "string" || body.customerName.trim().length < 1 || body.customerName.trim().length > 120
    || ("phone" in body && (typeof body.phone !== "string" || body.phone.length > 40))
    || ("email" in body && (typeof body.email !== "string" || body.email.length > 254 || (body.email !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email))))
    || ("notes" in body && (typeof body.notes !== "string" || body.notes.length > 2000))
    || typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)
    || typeof body.time !== "string" || !/^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(body.time)
    || typeof body.durationMinutes !== "number" || !Number.isInteger(body.durationMinutes) || body.durationMinutes < 1 || body.durationMinutes > 1440
    || ("selectedClientId" in body && (editing || typeof body.selectedClientId !== "string" || !validId(body.selectedClientId)))
    || ("sourceAppointmentId" in body && (editing || "selectedClientId" in body || typeof body.sourceAppointmentId !== "string" || !validId(body.sourceAppointmentId)))
    || (editing && (!("id" in body) || typeof body.id !== "string" || !validId(body.id)))
    || ("moonBath" in body && body.moonBath !== null && typeof body.moonBath !== "boolean")
    || (!editing && (!("moonBath" in body) || typeof body.moonBath !== "boolean"))
    || ("skinType" in body && body.skinType !== null && body.skinType !== "branca" && body.skinType !== "parda" && body.skinType !== "negra")
    || !Array.isArray(body.serviceIds) || body.serviceIds.length < 1 || body.serviceIds.length > 20 || !body.serviceIds.every((id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 64)) {
    return NextResponse.json({ error: "Preencha os dados obrigatórios com valores válidos." }, { status: 400 });
  }
  const parsedDate = new Date(`${body.date}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== body.date || body.date < "1900-01-01" || body.date > "9999-12-31") {
    return NextResponse.json({ error: "Informe uma data válida." }, { status: 400 });
  }
  const appointmentStart = `${body.date}T${body.time}:00.000000`;
  const appointmentEndDate = new Date(Date.parse(`${body.date}T${body.time}:00Z`) + body.durationMinutes * 60000);
  if (appointmentEndDate.getUTCFullYear() > 9999) return NextResponse.json({ error: "O término do agendamento está fora do período permitido." }, { status: 400 });
  const appointmentEnd = `${appointmentEndDate.toISOString().slice(0, 19)}.000000`;
  const confirmedBlocks = "confirmedBlocks" in body ? body.confirmedBlocks : [];
  if (!Array.isArray(confirmedBlocks) || confirmedBlocks.length > 100 || !confirmedBlocks.every(isBlockConflict)
    || new Set(confirmedBlocks.map((block) => block.id)).size !== confirmedBlocks.length) {
    return NextResponse.json({ error: "Confirmação de bloqueios inválida." }, { status: 400 });
  }
  const birthDate = "birthDate" in body ? body.birthDate : null;
  if (birthDate !== null) {
    if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate < "0001-01-01") {
      return NextResponse.json({ error: "Informe uma data de nascimento válida." }, { status: 400 });
    }
    if (!validBirthDate(birthDate)) {
      return NextResponse.json({ error: "Informe uma data de nascimento válida que não esteja no futuro." }, { status: 400 });
    }
  }
  const companion = "companion" in body ? body.companion : null;
  const packageInput = "packageSession" in body ? body.packageSession : undefined;
  if (packageInput !== undefined && packageInput !== null && (!isPackageRequest(packageInput) || !body.serviceIds.includes(packageInput.serviceId))) {
    return NextResponse.json({ error: "Selecione pacote, serviço e sessão válidos." }, { status: 400 });
  }
  const packageRequest = packageInput;
  const depositCents = "depositCents" in body ? body.depositCents : null;
  if (depositCents !== null && (typeof depositCents !== "number" || !Number.isInteger(depositCents) || depositCents < 1000 || depositCents > 10000 || depositCents % 1000 !== 0)) {
    return NextResponse.json({ error: "Selecione um valor de sinal entre R$ 10 e R$ 100, em intervalos de R$ 10." }, { status: 400 });
  }
  let companionData: { name: string; phone: string; email: string; birthDate?: string | null } | null = null;
  if (companion !== null) {
    if (typeof companion !== "object" || !("name" in companion) || typeof companion.name !== "string" || !companion.name.trim() || companion.name.trim().length > 120
      || !("phone" in companion) || typeof companion.phone !== "string" || companion.phone.length > 40 || (companion.phone.trim() !== "" && !/\d/.test(companion.phone))
      || !("email" in companion) || typeof companion.email !== "string" || companion.email.length > 254 || (companion.email.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companion.email.trim()))) {
      return NextResponse.json({ error: "Informe os dados válidos da amiga." }, { status: 400 });
    }
    let companionBirthDate: string | null | undefined;
    if ("birthDate" in companion) {
      if (!validBirthDate(companion.birthDate)) {
        return NextResponse.json({ error: "Informe uma data de nascimento válida para a cliente 2, que não esteja no futuro." }, { status: 400 });
      }
      companionBirthDate = companion.birthDate;
    }
    companionData = { name: companion.name.trim(), phone: companion.phone.trim(), email: companion.email.trim(), birthDate: companionBirthDate };
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const serviceIds: string[] = body.serviceIds;
    const id = editing && "id" in body && typeof body.id === "string" ? body.id : randomUUID();
    const moonBath = "moonBath" in body && typeof body.moonBath === "boolean" ? body.moonBath : null;
    const skinType = "skinType" in body && (body.skinType === "branca" || body.skinType === "parda" || body.skinType === "negra") ? body.skinType : null;
    const phone = "phone" in body && typeof body.phone === "string" ? body.phone.trim() : "";
    const email = "email" in body && typeof body.email === "string" ? body.email.trim() : "";
    const notes = "notes" in body && typeof body.notes === "string" ? body.notes.trim() : "";
    if (phone && !/\d/.test(phone)) return NextResponse.json({ error: "Informe um telefone válido." }, { status: 400 });
    const confirmedClientId = "confirmedClientId" in body && typeof body.confirmedClientId === "string" && validId(body.confirmedClientId) ? body.confirmedClientId : null;
    const confirmedCompanionId = "confirmedCompanionId" in body && typeof body.confirmedCompanionId === "string" && validId(body.confirmedCompanionId) ? body.confirmedCompanionId : null;
    const customerName = body.customerName.trim();
    const date = body.date;
    const time = body.time;
    const duration = body.durationMinutes;
    const primaryKey = phone.replace(/\D/g, "");
    const companionKey = companionData?.phone.replace(/\D/g, "") ?? "";
    if (primaryKey && primaryKey === companionKey) return NextResponse.json({ error: "Informe telefones diferentes para as duas clientes." }, { status: 400 });
    const result = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      const [previous] = editing ? await tx<{ services: { id: string; name: string }[]; client_id: string | null; companion_client_id: string | null; deposit_cents: number | null; package_session: PackageSession | null }[]>`select services, client_id, companion_client_id, deposit_cents, package_session from public.portal_appointments where id=${id} for update` : [];
      if (editing && !previous) return { kind: "missing" as const };
      const available = await tx<{ id: string; name: string }[]>`select id, name from public.portal_services where id in ${tx(serviceIds)}`;
      const historical = [...(previous?.services ?? [])];
      const services: { id: string; name: string }[] = [];
      for (const serviceId of serviceIds) {
        const index = historical.findIndex((service) => service.id === serviceId);
        const service = index >= 0 ? historical.splice(index, 1)[0] : available.find((item) => item.id === serviceId);
        if (!service) return { kind: "service_missing" as const };
        services.push(service);
      }
      const serviceData = tx.json(services);
      const resolvePrimary = !editing || ((!!companionData || !!skinType || !!packageRequest) && !previous?.client_id);
      const selectedClientId = "selectedClientId" in body && typeof body.selectedClientId === "string" ? body.selectedClientId : null;
      const sourceAppointmentId = "sourceAppointmentId" in body && typeof body.sourceAppointmentId === "string" ? body.sourceAppointmentId : null;
      const [sourceAppointment] = sourceAppointmentId
        ? await tx<{ customer_name: string; customer_phone: string; companion_client_id: string | null }[]>`
          select customer_name, customer_phone, companion_client_id from public.portal_appointments
          where id=${sourceAppointmentId} and client_id is null
            and appointment_date + appointment_time + duration_minutes * interval '1 minute' <= now() at time zone 'America/Sao_Paulo'
          for update`
        : [];
      if (sourceAppointmentId && (!sourceAppointment || sourceAppointment.customer_name.trim() !== customerName
        || sourceAppointment.customer_phone.replace(/\D/g, "") !== primaryKey)) {
        return { kind: "selected_client_changed" as const };
      }
      const [selectedClient] = selectedClientId
        ? await tx<{ id: string; name: string; phone: string }[]>`select id, name, phone from public.portal_clients where id=${selectedClientId} for update`
        : [];
      if (selectedClientId && (!selectedClient || selectedClient.name.trim() !== customerName || selectedClient.phone.replace(/\D/g, "") !== primaryKey)) {
        return { kind: "selected_client_changed" as const };
      }
      const [phoneClient] = !selectedClientId && resolvePrimary && primaryKey ? await tx<{ id: string; name: string }[]>`select id, name from public.portal_clients where phone_key=${primaryKey} for update` : [];
      const existingPrimary = selectedClient ?? phoneClient;
      if (existingPrimary && existingPrimary.name.toLocaleLowerCase("pt-BR") !== customerName.toLocaleLowerCase("pt-BR") && existingPrimary.id !== confirmedClientId) {
        return { kind: "confirmation" as const, client: existingPrimary, participant: "primary" as const };
      }
      const [existingCompanion] = companionData && companionKey ? await tx<{ id: string; name: string }[]>`select id, name from public.portal_clients where phone_key=${companionKey} for update` : [];
      if (existingCompanion && previous?.companion_client_id && existingCompanion.id !== previous.companion_client_id) {
        return { kind: "companion_phone_conflict" as const };
      }
      if (existingCompanion && !previous?.companion_client_id && existingCompanion.name.toLocaleLowerCase("pt-BR") !== companionData?.name.toLocaleLowerCase("pt-BR") && existingCompanion.id !== confirmedCompanionId) {
        return { kind: "confirmation" as const, client: existingCompanion, participant: "companion" as const };
      }
      const primaryId = previous?.client_id ?? existingPrimary?.id ?? (resolvePrimary ? randomUUID() : null);
      const companionId = companionData ? previous?.companion_client_id ?? existingCompanion?.id ?? randomUUID() : null;
      if (primaryId && companionId === primaryId) return { kind: "same_client" as const };
      if (sourceAppointment && sourceAppointment.companion_client_id === primaryId) return { kind: "selected_client_changed" as const };

      let session = packageRequest === undefined ? previous?.package_session ?? null : null;
      if (session && !serviceIds.includes(session.serviceId)) return { kind: "package_invalid" as const };
      if (packageRequest) {
        if (!primaryId) return { kind: "package_invalid" as const };
        if (!editing && existingPrimary && !selectedClientId && !sourceAppointmentId) return { kind: "package_select_client" as const };
        let packageName: string;
        let items: PackageItem[];
        let enrollmentId: string;
        let used: number[] = [];
        if (packageRequest.enrollmentId) {
          const rows = await tx<{ package_session: unknown }[]>`select package_session from public.portal_appointments where client_id=${primaryId} and package_session->>'enrollmentId'=${packageRequest.enrollmentId} and id<>${id} for update`;
          const sessions = rows.map((row) => {
            if (!validPackageSession(row.package_session)) throw new Error("Sessão de pacote inválida.");
            return row.package_session;
          });
          const original = previous?.package_session?.enrollmentId === packageRequest.enrollmentId ? previous.package_session : null;
          const reference = sessions[0] ?? original;
          if (!reference || !validPackageSession(reference) || reference.packageId !== packageRequest.packageId
            || sessions.some((item) => item.packageId !== reference.packageId || item.packageName !== reference.packageName || JSON.stringify(item.items) !== JSON.stringify(reference.items))) return { kind: "package_invalid" as const };
          packageName = reference.packageName;
          items = reference.items;
          enrollmentId = reference.enrollmentId;
          used = sessions.filter((item) => item.serviceId === packageRequest.serviceId).map((item) => item.number);
        } else {
          const [catalog] = await tx<{ name: string; items: PackageItem[] }[]>`select name, items from public.portal_packages where id=${packageRequest.packageId}`;
          if (!catalog) return { kind: "package_invalid" as const };
          packageName = catalog.name;
          items = catalog.items;
          enrollmentId = randomUUID();
        }
        session = { enrollmentId, packageId: packageRequest.packageId, packageName, items, serviceId: packageRequest.serviceId, number: packageRequest.number };
        if (!validPackageSession(session)) return { kind: "package_invalid" as const };
        const total = items.find((item) => item.id === packageRequest.serviceId)?.sessions;
        if (!total) return { kind: "package_invalid" as const };
        const suggested = nextPackageSession(total, used);
        const unchanged = previous?.package_session?.enrollmentId === enrollmentId && previous.package_session.serviceId === packageRequest.serviceId && previous.package_session.number === packageRequest.number;
        const confirmed = "confirmedPackage" in body && typeof body.confirmedPackage === "object" && body.confirmedPackage !== null
          && "suggested" in body.confirmedPackage && body.confirmedPackage.suggested === suggested
          && "number" in body.confirmedPackage && body.confirmedPackage.number === packageRequest.number;
        if (!unchanged && suggested !== packageRequest.number && !confirmed) return { kind: "package_confirmation" as const, suggested, number: packageRequest.number, total };
      }

      const conflicts = await tx<BlockConflict[]>`
        select id, to_char(starts_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') as start,
          to_char(ends_at, 'YYYY-MM-DD"T"HH24:MI:SS.US') as "end",
          all_day as "allDay", reason, series_id as "seriesId"
        from public.portal_blocks
        where starts_at < ${appointmentEnd}::timestamp and ends_at > ${appointmentStart}::timestamp
        order by id for update`;
      if (conflicts.some((block) => block.allDay)) return { kind: "all_day_block" as const };
      if (conflicts.length > 100) return { kind: "too_many_blocks" as const };
      if (conflicts.length && (conflicts.length !== confirmedBlocks.length || conflicts.some((block) => {
        const confirmed = confirmedBlocks.find((entry) => entry.id === block.id);
        return !confirmed || confirmed.start !== block.start || confirmed.end !== block.end
          || confirmed.allDay !== block.allDay || confirmed.reason !== block.reason || confirmed.seriesId !== block.seriesId;
      }))) return { kind: "block_confirmation" as const, blocks: conflicts };

      if (resolvePrimary) {
        if (!existingPrimary) {
          await tx`insert into public.portal_clients (id, name, phone, email, birth_date, notes) values (${primaryId}, ${customerName}, ${phone}, ${email}, ${birthDate}, ${notes})`;
        } else {
          await tx`update public.portal_clients set email=case when email='' then ${email} else email end, birth_date=coalesce(birth_date, ${birthDate}), notes=case when notes='' then ${notes} else notes end where id=${primaryId}`;
        }
      }
      if (companionData && companionId) {
        if (previous?.companion_client_id) {
          if (companionData.birthDate === undefined) {
            await tx`update public.portal_clients set name=${companionData.name}, phone=${companionData.phone}, email=${companionData.email} where id=${companionId}`;
          } else {
            await tx`update public.portal_clients set name=${companionData.name}, phone=${companionData.phone}, email=${companionData.email}, birth_date=${companionData.birthDate} where id=${companionId}`;
          }
        } else if (existingCompanion) {
          await tx`update public.portal_clients set email=case when email='' then ${companionData.email} else email end, birth_date=coalesce(birth_date, ${companionData.birthDate ?? null}) where id=${companionId}`;
        } else {
          await tx`insert into public.portal_clients (id, name, phone, email, birth_date) values (${companionId}, ${companionData.name}, ${companionData.phone}, ${companionData.email}, ${companionData.birthDate ?? null})`;
        }
      }
      if (sourceAppointmentId && primaryId) {
        await tx`update public.portal_appointments set client_id=${primaryId} where id=${sourceAppointmentId}`;
      }
      if (skinType && primaryId) {
        await tx`update public.portal_clients set skin_type=${skinType} where id=${primaryId}`;
      }
      for (const block of conflicts) {
        const before = block.start < appointmentStart;
        const after = block.end > appointmentEnd;
        if (before && after) {
          await tx`update public.portal_blocks set ends_at=${appointmentStart}::timestamp where id=${block.id}`;
          await tx`insert into public.portal_blocks (id, starts_at, ends_at, all_day, reason, series_id) values (${randomUUID()}, ${appointmentEnd}::timestamp, ${block.end}::timestamp, false, ${block.reason}, ${block.seriesId})`;
        } else if (before) {
          await tx`update public.portal_blocks set ends_at=${appointmentStart}::timestamp where id=${block.id}`;
        } else if (after) {
          await tx`update public.portal_blocks set starts_at=${appointmentEnd}::timestamp where id=${block.id}`;
        } else {
          await tx`delete from public.portal_blocks where id=${block.id}`;
        }
      }
      if (editing) {
        const updated = await tx<{ client_id: string | null }[]>`update public.portal_appointments set customer_name=${customerName}, customer_phone=${phone}, customer_email=${email}, customer_birth_date=${birthDate}, notes=${notes}, appointment_date=${date}, appointment_time=${time}, duration_minutes=${duration}, moon_bath=${moonBath}, services=${serviceData}, deposit_cents=${"depositCents" in body ? depositCents : previous?.deposit_cents ?? null}, client_id=${primaryId}, companion_client_id=${companionId}, package_session=${session ? tx.json(session) : null} where id=${id} returning client_id`;
        if (!updated.length) throw new Error("Agendamento bloqueado para edição não foi atualizado.");
        if (previous?.client_id) {
          await tx`update public.portal_clients set name=${customerName}, phone=${phone}, email=${email}, birth_date=${birthDate} where id=${previous.client_id}`;
        }
      } else {
        await tx`insert into public.portal_appointments (id, client_id, companion_client_id, customer_name, customer_phone, customer_email, customer_birth_date, notes, appointment_date, appointment_time, duration_minutes, moon_bath, services, deposit_cents, package_session)
          values (${id}, ${primaryId}, ${companionId}, ${customerName}, ${phone}, ${email}, ${birthDate}, ${notes}, ${date}, ${time}, ${duration}, ${moonBath}, ${serviceData}, ${depositCents}, ${session ? tx.json(session) : null})`;
      }
      return {
        kind: "saved" as const,
        blocksAdjusted: conflicts.length > 0,
        messageAppointment: {
          customerName: editing && previous?.client_id ? customerName : existingPrimary?.name ?? customerName,
          companionName: companionData ? (previous?.companion_client_id ? companionData.name : existingCompanion?.name ?? companionData.name) : null,
          date,
          time,
          services,
        },
      };
    });
    if (result.kind === "missing") return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    if (result.kind === "service_missing") return NextResponse.json({ error: "Um dos serviços selecionados não está mais disponível." }, { status: 400 });
    if (result.kind === "selected_client_changed") return NextResponse.json({ error: "O cadastro selecionado mudou ou não foi encontrado. Selecione a cliente novamente." }, { status: 409 });
    if (result.kind === "confirmation") return NextResponse.json({ error: "Este telefone pertence a uma cliente com outro nome. Confirme se é a mesma pessoa.", client: result.client, participant: result.participant }, { status: 409 });
    if (result.kind === "companion_phone_conflict") return NextResponse.json({ error: "O telefone da amiga já pertence a outra cliente. Revise o cadastro antes de salvar." }, { status: 409 });
    if (result.kind === "same_client") return NextResponse.json({ error: "Selecione duas clientes diferentes." }, { status: 400 });
    if (result.kind === "package_invalid") return NextResponse.json({ error: "Pacote ou sessão não encontrado. Confira os dados e tente novamente." }, { status: 409 });
    if (result.kind === "package_select_client") return NextResponse.json({ error: "Selecione a cliente cadastrada pelo nome para consultar os pacotes dela." }, { status: 409 });
    if (result.kind === "package_confirmation") return NextResponse.json({ error: "Confirme a sessão escolhida.", packageConfirmation: { suggested: result.suggested, number: result.number, total: result.total } }, { status: 409 });
    if (result.kind === "all_day_block") return NextResponse.json({ error: "Este horário conflita com uma folga ou bloqueio de dia inteiro. Ajuste esse bloqueio manualmente." }, { status: 409 });
    if (result.kind === "too_many_blocks") return NextResponse.json({ error: "Há muitos bloqueios neste período. Ajuste-os manualmente antes de agendar." }, { status: 409 });
    if (result.kind === "block_confirmation") return NextResponse.json({ error: "O agendamento avança sobre um bloqueio.", blocks: result.blocks }, { status: 409 });
    return NextResponse.json({ id, blocksAdjusted: result.blocksAdjusted, messageAppointment: result.messageAppointment }, { status: editing ? 200 : 201 });
  } catch (error) {
    if (error instanceof Error && error.message.includes("portal_blocked_time")) {
      return NextResponse.json({ error: "O período escolhido está bloqueado. Escolha outro horário." }, { status: 409 });
    }
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "Este telefone já está cadastrado para outra cliente." }, { status: 409 });
    }

    console.error("Falha ao salvar agendamento do portal:", error);
    return NextResponse.json({ error: "Não foi possível salvar o agendamento." }, { status: 500 });
  }

}

export async function POST(request: Request) { return save(request, false); }
export async function PUT(request: Request) { return save(request, true); }

export async function DELETE(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400 }); }
  if (typeof body !== "object" || body === null || !("ids" in body) || !Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 100 || !body.ids.every((id: unknown) => typeof id === "string" && validId(id))) {
    return NextResponse.json({ error: "Selecione agendamentos válidos." }, { status: 400 });
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const ids: string[] = body.ids;
    const deleted = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      const unlinked = await tx<{ customer_name: string; customer_phone: string; customer_email: string; customer_birth_date: string | null; notes: string }[]>`
        select customer_name, customer_phone, customer_email, customer_birth_date, notes
        from public.portal_appointments where id in ${tx(ids)} and client_id is null for update
      `;
      for (const appointment of unlinked) {
        await tx`insert into public.portal_clients (id, name, phone, email, birth_date, notes)
          values (${randomUUID()}, ${appointment.customer_name}, ${appointment.customer_phone}, ${appointment.customer_email}, ${appointment.customer_birth_date}, ${appointment.notes})`;
      }
      return tx`delete from public.portal_appointments where id in ${tx(ids)} returning id`;
    });
    return NextResponse.json({ deleted: deleted.length });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "Não foi possível preservar os dados da cliente: o telefone já está cadastrado. Revise o cadastro antes de excluir o agendamento." }, { status: 409 });
    }
    console.error("Falha ao remover agendamentos:", error);
    return NextResponse.json({ error: "Não foi possível remover os agendamentos." }, { status: 500 });
  }
}
