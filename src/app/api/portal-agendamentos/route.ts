import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getDatabaseClient } from "@/lib/database";
import type { PortalAppointment } from "@/app/portal-agendamentos/portal-appointment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  customer_name: string;
  appointment_date: string;
  appointment_time: string;
  duration_minutes: number;
  moon_bath: boolean | null;
  services: { id: string; name: string }[];
  notes?: string;
};

function mapRow(row: Row): PortalAppointment {
  return { id: row.id, customerName: row.customer_name, date: row.appointment_date, time: row.appointment_time.slice(0, 5), durationMinutes: row.duration_minutes, moonBath: row.moon_bath, services: row.services, notes: row.notes ?? "" };
}

const validId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function GET(request: Request) {
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (id !== null) {
      if (!validId(id)) return NextResponse.json({ error: "Agendamento inválido." }, { status: 400 });
      const [row] = await sql<(Row & { customer_phone: string; customer_email: string; customer_birth_date: string | null; notes: string })[]>`
        select a.id, coalesce(c.name, a.customer_name) as customer_name, a.appointment_date::text, a.appointment_time::text, a.duration_minutes, a.moon_bath, a.services,
          coalesce(c.phone, a.customer_phone) as customer_phone, coalesce(c.email, a.customer_email) as customer_email,
          (case when c.id is not null then c.birth_date else a.customer_birth_date end)::text as customer_birth_date, a.notes
        from public.portal_appointments a left join public.portal_clients c on c.id = a.client_id where a.id = ${id}`;
      if (!row) return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
      return NextResponse.json({ appointment: { ...mapRow(row), phone: row.customer_phone, email: row.customer_email, birthDate: row.customer_birth_date, notes: row.notes } }, { headers: { "Cache-Control": "no-store" } });
    }
    const rows = await sql<Row[]>`select id, customer_name, appointment_date::text, appointment_time::text, duration_minutes, moon_bath, services, notes from public.portal_appointments order by appointment_date, appointment_time, id`;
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
    || (editing && (!("id" in body) || typeof body.id !== "string" || !validId(body.id)))
    || ("moonBath" in body && body.moonBath !== null && typeof body.moonBath !== "boolean")
    || !Array.isArray(body.serviceIds) || body.serviceIds.length < 1 || body.serviceIds.length > 20 || !body.serviceIds.every((id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 64)) {
    return NextResponse.json({ error: "Preencha os dados obrigatórios com valores válidos." }, { status: 400 });
  }
  const parsedDate = new Date(`${body.date}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== body.date || body.date < "1900-01-01" || body.date > "9999-12-31") {
    return NextResponse.json({ error: "Informe uma data válida." }, { status: 400 });
  }
  const birthDate = "birthDate" in body ? body.birthDate : null;
  if (birthDate !== null) {
    if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate < "0001-01-01") {
      return NextResponse.json({ error: "Informe uma data de nascimento válida." }, { status: 400 });
    }
    const parsedBirthDate = new Date(`${birthDate}T00:00:00Z`);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (Number.isNaN(parsedBirthDate.getTime()) || parsedBirthDate.toISOString().slice(0, 10) !== birthDate || birthDate > today) {
      return NextResponse.json({ error: "Informe uma data de nascimento válida que não esteja no futuro." }, { status: 400 });
    }
  }
  const sql = getDatabaseClient();
  if (!sql) return NextResponse.json({ error: "Banco de dados não configurado." }, { status: 503 });
  try {
    const serviceIds: string[] = body.serviceIds;
    const id = editing && "id" in body && typeof body.id === "string" ? body.id : randomUUID();
    const moonBath = "moonBath" in body && typeof body.moonBath === "boolean" ? body.moonBath : null;
    const phone = "phone" in body && typeof body.phone === "string" ? body.phone.trim() : "";
    const email = "email" in body && typeof body.email === "string" ? body.email.trim() : "";
    const notes = "notes" in body && typeof body.notes === "string" ? body.notes.trim() : "";
    if (phone && !/\d/.test(phone)) return NextResponse.json({ error: "Informe um telefone válido." }, { status: 400 });
    const confirmedClientId = "confirmedClientId" in body && typeof body.confirmedClientId === "string" && validId(body.confirmedClientId) ? body.confirmedClientId : null;
    const customerName = body.customerName.trim();
    const date = body.date;
    const time = body.time;
    const duration = body.durationMinutes;
    const result = await sql.begin("isolation level read committed", async (tx) => {
      await tx`select pg_advisory_xact_lock(74328910)`;
      const [previous] = editing ? await tx<{ services: { id: string; name: string }[] }[]>`select services from public.portal_appointments where id=${id} for update` : [];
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
      if (editing) {
        const updated = await tx<{ client_id: string | null }[]>`update public.portal_appointments set customer_name=${customerName}, customer_phone=${phone}, customer_email=${email}, customer_birth_date=${birthDate}, notes=${notes}, appointment_date=${date}, appointment_time=${time}, duration_minutes=${duration}, moon_bath=${moonBath}, services=${serviceData} where id=${id} returning client_id`;
        if (!updated.length) return { kind: "missing" as const };
        if (updated[0].client_id) {
          await tx`update public.portal_clients set name=${customerName}, phone=${phone}, email=${email}, birth_date=${birthDate} where id=${updated[0].client_id}`;
        }
      } else {
        const key = phone.replace(/\D/g, "");
        const [existing] = key ? await tx<{ id: string; name: string }[]>`select id, name from public.portal_clients where phone_key=${key} for update` : [];
        if (existing && existing.name.toLocaleLowerCase("pt-BR") !== customerName.toLocaleLowerCase("pt-BR") && existing.id !== confirmedClientId) {
          return { kind: "confirmation" as const, client: existing };
        }
        const clientId = existing?.id ?? randomUUID();
        if (!existing) {
          await tx`insert into public.portal_clients (id, name, phone, email, birth_date, notes) values (${clientId}, ${customerName}, ${phone}, ${email}, ${birthDate}, ${notes})`;
        } else {
          await tx`update public.portal_clients set email=case when email='' then ${email} else email end, birth_date=coalesce(birth_date, ${birthDate}), notes=case when notes='' then ${notes} else notes end where id=${clientId}`;
        }
        await tx`insert into public.portal_appointments (id, client_id, customer_name, customer_phone, customer_email, customer_birth_date, notes, appointment_date, appointment_time, duration_minutes, moon_bath, services)
          values (${id}, ${clientId}, ${customerName}, ${phone}, ${email}, ${birthDate}, ${notes}, ${date}, ${time}, ${duration}, ${moonBath}, ${serviceData})`;
      }
      return { kind: "saved" as const };
    });
    if (result.kind === "missing") return NextResponse.json({ error: "Agendamento não encontrado." }, { status: 404 });
    if (result.kind === "service_missing") return NextResponse.json({ error: "Um dos serviços selecionados não está mais disponível." }, { status: 400 });
    if (result.kind === "confirmation") return NextResponse.json({ error: "Este telefone pertence a uma cliente com outro nome. Confirme se é a mesma pessoa.", client: result.client }, { status: 409 });
    return NextResponse.json({ id }, { status: editing ? 200 : 201 });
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
