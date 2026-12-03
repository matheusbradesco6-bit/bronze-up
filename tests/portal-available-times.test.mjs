import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function load(path, require) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loadedModule = { exports: {} };
  new Function("require", "module", "exports", code)(require, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

const appointmentHelpers = load("../src/app/portal-agendamentos/portal-appointment.ts", () => { throw new Error("Importação inesperada"); });
const { calculateAgendaSuggestions, calculateAvailableTimes, excludePastTimes, fetchAvailabilityData, validAvailabilityAppointments, validAvailabilityBlocks } = load(
  "../src/app/portal-agendamentos/available-times.ts",
  (name) => {
    if (name === "./portal-appointment") return appointmentHelpers;
    throw new Error(`Importação inesperada: ${name}`);
  },
);
const now = new Date("2026-12-01T10:00:00Z");
const appointment = (date, time, durationMinutes, name) => ({
  id: "1", customerName: "Teste", date, time, durationMinutes, moonBath: false,
  services: [{ id: "servico", name }],
});

test("sugestões respeitam duração, almoço e último início", () => {
  const single = calculateAvailableTimes("2026-12-05", [], [], false, now);
  assert.deepEqual(single.sunray, ["09:00", "10:00", "11:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"]);
  assert.deepEqual(single.fiorini, single.sunray);
  const moonBath = calculateAvailableTimes("2026-12-05", [], [], true, now);
  assert.deepEqual(moonBath.sunray, ["09:00", "10:30", "13:00", "14:30", "16:00", "17:30"]);
});

test("considera sobreposições por máquina, bloqueios e agendamento sem máquina", () => {
  const appointments = [
    appointment("2026-12-05", "09:30", 75, "Sunray"),
    appointment("2026-12-05", "16:00", 60, "Outro serviço"),
  ];
  const blocks = [{ start: "2026-12-05T13:15", end: "2026-12-05T14:15" }];
  const result = calculateAvailableTimes("2026-12-05", appointments, blocks, false, now);
  assert.deepEqual(result.sunray, ["11:00", "15:00", "17:00", "18:00"]);
  assert.deepEqual(result.fiorini, ["09:00", "10:00", "11:00", "15:00", "17:00", "18:00"]);
  assert.equal(result.unidentified, true);
});

test("respeita bloqueio de dia inteiro, virada de dia e horários passados em São Paulo", () => {
  const overnight = [appointment("2026-12-04", "23:00", 660, "Fiorini")];
  const result = calculateAvailableTimes("2026-12-05", overnight, [], false, now);
  assert.equal(result.fiorini.includes("09:00"), false);
  assert.equal(result.fiorini.includes("10:00"), true);
  const allDay = [{ start: "2026-12-05T00:00", end: "2026-12-06T00:00" }];
  assert.deepEqual(calculateAvailableTimes("2026-12-05", [], allDay, true, now).sunray, []);
  const current = calculateAvailableTimes("2026-12-05", [], [], false, new Date("2026-12-05T14:30:00Z"));
  assert.deepEqual(current.sunray, ["13:00", "14:00", "15:00", "16:00", "17:00", "18:00"]);
  const later = excludePastTimes("2026-12-05", current, new Date("2026-12-05T16:00:00Z"));
  assert.equal(later.sunray.includes("13:00"), false);
  assert.equal(later.sunray.includes("14:00"), true);
  assert.deepEqual(calculateAvailableTimes("2026-12-04", [], [], false, new Date("2026-12-05T14:30:00Z")).sunray, []);
});

test("dados inválidos não são aceitos como agenda livre", () => {
  assert.equal(validAvailabilityAppointments([{ ...appointment("2026-12-05", "09:00", 60, "Sunray"), services: null }]), false);
  assert.equal(validAvailabilityBlocks([{ start: "2026-12-05T10:00" }]), false);
  assert.throws(() => calculateAvailableTimes("2026-12-05", [appointment("2026-02-30", "09:00", 60, "Sunray")], [], false, now), /inválido/);
  assert.throws(() => calculateAvailableTimes("2026-12-05", [], [{ start: "2026-12-05T12:00", end: "2026-12-05T11:00" }], false, now), /inválido/);
});

test("sugestões da agenda respeitam 1h15 sem BDL e evitam o almoço", () => {
  const withoutMoon = calculateAgendaSuggestions("2026-12-05", [], [], false, now);
  const withMoon = calculateAgendaSuggestions("2026-12-05", [], [], true, now);
  assert.deepEqual(withoutMoon.sunray, ["09:00", "10:15", "13:00", "14:15", "15:30", "16:45", "18:00"]);
  assert.deepEqual(withMoon.sunray, ["09:00", "10:30", "13:00", "14:30", "16:00", "17:30"]);
  assert.deepEqual(withoutMoon.sunray, withoutMoon.fiorini);
  assert.deepEqual(withMoon.sunray, withMoon.fiorini);
});

test("sugestões se adaptam a atendimentos por máquina e bloqueios", () => {
  const appointments = [appointment("2026-12-05", "09:30", 75, "Sunray")];
  const blocks = [{ start: "2026-12-05T13:15", end: "2026-12-05T14:15" }];
  const withoutMoon = calculateAgendaSuggestions("2026-12-05", appointments, blocks, false, now);
  const withMoon = calculateAgendaSuggestions("2026-12-05", appointments, blocks, true, now);
  assert.deepEqual(withoutMoon.sunray, ["10:45", "14:15", "15:30", "16:45", "18:00"]);
  assert.deepEqual(withoutMoon.fiorini, ["09:00", "10:15", "14:15", "15:30", "16:45", "18:00"]);
  assert.deepEqual(withMoon.sunray, ["14:15", "15:45", "17:15"]);
  const unidentified = calculateAgendaSuggestions("2026-12-05", [appointment("2026-12-05", "09:00", 60, "Outro")], [], false, now);
  assert.equal(unidentified.unidentified, true);
  assert.equal(unidentified.sunray[0], "10:00");
  assert.equal(unidentified.fiorini[0], "10:00");
});

test("sugestões respeitam bloqueio integral, dia anterior e horário atual", () => {
  const allDay = [{ start: "2026-12-05T00:00", end: "2026-12-06T00:00" }];
  assert.deepEqual(calculateAgendaSuggestions("2026-12-05", [], allDay, false, now).sunray, []);
  const overnight = [appointment("2026-12-04", "23:00", 660, "Fiorini")];
  assert.equal(calculateAgendaSuggestions("2026-12-05", overnight, [], false, now).fiorini[0], "10:00");
  const current = new Date("2026-12-05T14:10:00Z");
  assert.equal(calculateAgendaSuggestions("2026-12-05", [], [], false, current).sunray[0], "13:00");
  assert.deepEqual(calculateAgendaSuggestions("2026-12-04", [], [], false, current).sunray, []);
});

test("sugestões podem terminar às 12h e se adaptam a bloqueio além do almoço", () => {
  const appointments = [appointment("2026-12-05", "09:00", 105, "Sunray")];
  const blocks = [{ start: "2026-12-05T12:30", end: "2026-12-05T13:30" }];
  const withoutMoon = calculateAgendaSuggestions("2026-12-05", appointments, blocks, false, now);
  assert.deepEqual(withoutMoon.sunray, ["10:45", "13:30", "14:45", "16:00", "17:15"]);
  assert.deepEqual(withoutMoon.fiorini, ["09:00", "10:15", "13:30", "14:45", "16:00", "17:15"]);
});

test("consulta apenas a agenda e os bloqueios e valida as respostas", async (t) => {
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    paths.push([url, options.cache]);
    return Response.json(url.endsWith("agendamentos") ? { appointments: [] } : { blocks: [] });
  });
  assert.deepEqual(await fetchAvailabilityData(new AbortController().signal), { appointments: [], blocks: [] });
  assert.deepEqual(paths, [["/api/portal-agendamentos", "no-store"], ["/api/portal-bloqueios", "no-store"]]);
});

test("rejeita respostas inválidas", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.endsWith("agendamentos") ? { appointments: [] } : { blocks: null }));
  await assert.rejects(fetchAvailabilityData(new AbortController().signal), /dados da agenda ou dos bloqueios são inválidos/);
});

test("uma resposta de erro cancela a outra consulta sem esperar por ela", async (t) => {
  let cancelled = false;
  t.mock.method(globalThis, "fetch", (url, { signal }) => {
    if (url.endsWith("agendamentos")) return Promise.resolve(new Response(null, { status: 500 }));
    return new Promise((_resolve, reject) => signal.addEventListener("abort", () => {
      cancelled = true;
      reject(new DOMException("Abortado", "AbortError"));
    }, { once: true }));
  });
  await assert.rejects(fetchAvailabilityData(new AbortController().signal), /Não foi possível consultar/);
  assert.equal(cancelled, true);
});

test("interrompe a consulta após 15 segundos sem mostrar agenda livre", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Abortado", "AbortError")), { once: true });
  }));
  const request = fetchAvailabilityData(new AbortController().signal);
  const rejected = assert.rejects(request, { name: "AbortError" });
  t.mock.timers.tick(15000);
  await rejected;
});

test("cancela consultas quando a tela é fechada", async (t) => {
  t.mock.method(globalThis, "fetch", (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Abortado", "AbortError")), { once: true });
  }));
  const controller = new AbortController();
  const request = fetchAvailabilityData(controller.signal);
  const rejected = assert.rejects(request, { name: "AbortError" });
  controller.abort();
  await rejected;
});
