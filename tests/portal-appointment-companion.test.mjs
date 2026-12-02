import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
const source = readFileSync(new URL("../src/app/api/portal-agendamentos/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loadedModule = { exports: {} };
new Function("require", "module", "exports", code)((name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : require(name), loadedModule, loadedModule.exports);
const { POST, PUT, GET } = loadedModule.exports;
const primaryId = "11111111-1111-4111-8111-111111111111";
const companionId = "22222222-2222-4222-8222-222222222222";
const appointmentId = "33333333-3333-4333-8333-333333333333";
const body = {
  customerName: "Ana", phone: "11911111111", email: "ana@example.com", birthDate: null,
  companion: { name: "Bia", phone: "11922222222", email: "bia@example.com", birthDate: "1992-03-10" },
  date: "2026-12-05", time: "08:00", durationMinutes: 60, serviceIds: ["service"],
};

function request(method, value) {
  return new Request("http://localhost/api/portal-agendamentos", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
}

function mockDatabase({ clients = {}, previous = null } = {}) {
  const calls = [];
  const tx = (strings, ...values) => {
    if (Array.isArray(strings) && !("raw" in strings)) return strings;
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ query, values });
    if (query.startsWith("select services, client_id")) return Promise.resolve(previous ? [previous] : []);
    if (query.startsWith("select id, name from public.portal_services")) return Promise.resolve([{ id: "service", name: "Serviço" }]);
    if (query.startsWith("select id, name from public.portal_clients")) return Promise.resolve(clients[values[0]] ? [clients[values[0]]] : []);
    if (query.startsWith("update public.portal_appointments")) return Promise.resolve([{ client_id: previous?.client_id ?? null }]);
    return Promise.resolve([]);
  };
  tx.json = (value) => value;
  return { calls, begin: async (_isolation, callback) => callback(tx) };
}

test("cadastra duas clientes e vincula ambas a um único agendamento", async () => {
  database = mockDatabase();
  const response = await POST(request("POST", body));
  assert.equal(response.status, 201);
  const clients = database.calls.filter(({ query }) => query.startsWith("insert into public.portal_clients"));
  const appointments = database.calls.filter(({ query }) => query.startsWith("insert into public.portal_appointments"));
  assert.equal(clients.length, 2);
  assert.equal(appointments.length, 1);
  assert.equal(appointments[0].values[1], clients[0].values[0]);
  assert.equal(appointments[0].values[2], clients[1].values[0]);
  assert.deepEqual(clients[1].values.slice(1), ["Bia", "11922222222", "bia@example.com", "1992-03-10"]);
});

test("rejeita dados inválidos e telefones iguais sem gravar", async () => {
  for (const companion of [
    { ...body.companion, name: " " },
    { ...body.companion, email: "inválido" },
    { ...body.companion, phone: "(11) 91111-1111" },
    { ...body.companion, birthDate: "1992-02-30" },
    { ...body.companion, birthDate: "9999-12-31" },
  ]) {
    database = mockDatabase();
    assert.equal((await POST(request("POST", { ...body, companion }))).status, 400);
    assert.equal(database.calls.length, 0);
  }
});

test("pede confirmação para telefone existente da amiga antes de gravar", async () => {
  database = mockDatabase({ clients: { "11922222222": { id: companionId, name: "Beatriz" } } });
  let response = await POST(request("POST", body));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).participant, "companion");
  assert.equal(database.calls.some(({ query }) => query.startsWith("insert") || query.startsWith("update")), false);
  response = await POST(request("POST", { ...body, confirmedCompanionId: companionId }));
  assert.equal(response.status, 201);
  const appointment = database.calls.find(({ query }) => query.startsWith("insert into public.portal_appointments"));
  assert.equal(appointment.values[2], companionId);
});

test("edição mantém ou desvincula a amiga sem excluir seu cadastro", async () => {
  const previous = { client_id: primaryId, companion_client_id: companionId, services: [{ id: "service", name: "Serviço" }] };
  database = mockDatabase({ previous, clients: { "11922222222": { id: companionId, name: "Bia" } } });
  let response = await PUT(request("PUT", { ...body, id: appointmentId, companion: { ...body.companion, name: "Beatriz" } }));
  assert.equal(response.status, 200);
  assert.ok(database.calls.some(({ query, values }) => query.startsWith("update public.portal_clients set name=") && values[0] === "Beatriz" && values[3] === "1992-03-10" && values.at(-1) === companionId));
  database = mockDatabase({ previous });
  response = await PUT(request("PUT", { ...body, id: appointmentId, companion: null }));
  assert.equal(response.status, 200);
  assert.ok(database.calls.every(({ query }) => !query.startsWith("delete from public.portal_clients")));
  const appointmentUpdate = database.calls.find(({ query }) => query.startsWith("update public.portal_appointments"));
  assert.equal(appointmentUpdate.values.at(-2), null);
});

test("detalhes retornam as duas clientes", async () => {
  database = async () => [{
    id: appointmentId, customer_name: "Ana", customer_phone: "11911111111", customer_email: "ana@example.com",
    customer_birth_date: null, companion_name: "Bia", companion_phone: "11922222222", companion_email: "bia@example.com", companion_birth_date: "1992-03-10",
    appointment_date: "2026-12-05", appointment_time: "08:00:00", duration_minutes: 60, moon_bath: null, deposit_cents: 5000, services: [], notes: "",
  }];
  const response = await GET(new Request(`http://localhost/api/portal-agendamentos?id=${appointmentId}`));
  const { appointment } = await response.json();
  assert.deepEqual(appointment.companion, body.companion);
  assert.equal(appointment.depositCents, 5000);
});

test("a listagem retorna o sinal para exibição na agenda", async () => {
  database = async () => [{
    id: appointmentId, customer_name: "Ana", companion_name: null, appointment_date: "2026-12-05", appointment_time: "08:00:00",
    duration_minutes: 60, moon_bath: null, deposit_cents: 5000, services: [], notes: "",
  }];
  const response = await GET(new Request("http://localhost/api/portal-agendamentos"));
  assert.equal((await response.json()).appointments[0].depositCents, 5000);
});

test("salva o sinal opcional nos limites e rejeita valores fora da faixa ou do intervalo", async () => {
  for (const depositCents of [null, 1000, 5000, 10000]) {
    database = mockDatabase();
    assert.equal((await POST(request("POST", { ...body, depositCents }))).status, 201);
    const appointment = database.calls.find(({ query }) => query.startsWith("insert into public.portal_appointments"));
    assert.equal(appointment.values.at(-1), depositCents);
  }
  for (const depositCents of [0, 999, 1500, 10001, 11000, "1000"]) {
    database = mockDatabase();
    assert.equal((await POST(request("POST", { ...body, depositCents }))).status, 400);
    assert.equal(database.calls.length, 0);
  }
});

test("edição preserva, altera ou remove o sinal conforme os dados enviados", async () => {
  const previous = { client_id: primaryId, companion_client_id: companionId, deposit_cents: 3000, services: [{ id: "service", name: "Serviço" }] };
  for (const [extra, expected] of [[{}, 3000], [{ depositCents: 7000 }, 7000], [{ depositCents: null }, null]]) {
    database = mockDatabase({ previous, clients: { "11922222222": { id: companionId, name: "Bia" } } });
    assert.equal((await PUT(request("PUT", { ...body, ...extra, id: appointmentId }))).status, 200);
    const update = database.calls.find(({ query }) => query.startsWith("update public.portal_appointments"));
    assert.match(update.query, /deposit_cents=\?/);
    assert.equal(update.values.at(-4), expected);
  }
});

test("edição antiga sem data da amiga preserva a data existente", async () => {
  const previous = { client_id: primaryId, companion_client_id: companionId, services: [{ id: "service", name: "Serviço" }] };
  database = mockDatabase({ previous, clients: { "11922222222": { id: companionId, name: "Bia" } } });
  const { birthDate, ...oldCompanion } = body.companion;
  assert.equal(birthDate, "1992-03-10");
  const response = await PUT(request("PUT", { ...body, id: appointmentId, companion: oldCompanion }));
  assert.equal(response.status, 200);
  const update = database.calls.find(({ query, values }) => query.startsWith("update public.portal_clients set name=") && values.at(-1) === companionId);
  assert.doesNotMatch(update.query, /birth_date/);
});

test("edição permite limpar a data de nascimento da cliente 2", async () => {
  const previous = { client_id: primaryId, companion_client_id: companionId, services: [{ id: "service", name: "Serviço" }] };
  database = mockDatabase({ previous, clients: { "11922222222": { id: companionId, name: "Bia" } } });
  const response = await PUT(request("PUT", { ...body, id: appointmentId, companion: { ...body.companion, birthDate: null } }));
  assert.equal(response.status, 200);
  const update = database.calls.find(({ query, values }) => query.startsWith("update public.portal_clients set name=") && values.at(-1) === companionId);
  assert.match(update.query, /birth_date=\?/);
  assert.equal(update.values[3], null);
});

test("ao associar cliente existente, preenche data de nascimento apenas se estiver vazia", async () => {
  database = mockDatabase({ clients: { "11922222222": { id: companionId, name: "Bia" } } });
  assert.equal((await POST(request("POST", body))).status, 201);
  const update = database.calls.find(({ query, values }) => query.startsWith("update public.portal_clients set email=") && values.at(-1) === companionId);
  assert.match(update.query, /birth_date=coalesce\(birth_date, \?\)/);
  assert.equal(update.values[1], "1992-03-10");
});

test("vincula também a cliente principal ao adicionar amiga a agendamento antigo", async () => {
  const previous = { client_id: null, companion_client_id: null, services: [{ id: "service", name: "Serviço" }] };
  database = mockDatabase({ previous });
  const response = await PUT(request("PUT", { ...body, id: appointmentId }));
  assert.equal(response.status, 200);
  const clients = database.calls.filter(({ query }) => query.startsWith("insert into public.portal_clients"));
  const update = database.calls.find(({ query }) => query.startsWith("update public.portal_appointments"));
  assert.equal(clients.length, 2);
  assert.equal(update.values.at(-3), clients[0].values[0]);
  assert.equal(update.values.at(-2), clients[1].values[0]);
});
