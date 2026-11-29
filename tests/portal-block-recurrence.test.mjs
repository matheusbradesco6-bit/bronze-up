import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
const source = readFileSync(new URL("../src/app/api/portal-bloqueios/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
const localRequire = (name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : require(name);
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
const { POST, DELETE } = loadedModule.exports;
const base = { startDate: "2026-12-28", endDate: "2027-01-06", startTime: "12:00", endTime: "13:00", allDay: false, reason: "Almoço", weekdays: [1, 3] };

function request(method, body) {
  return new Request("http://localhost/api/portal-bloqueios", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

function mockDatabase(conflict = false) {
  const calls = [];
  const sql = (strings, ...values) => {
    if (Array.isArray(strings) && !("raw" in strings)) return strings;
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ query, values });
    if (conflict && query.startsWith("insert")) throw new Error("portal_existing_appointment");
    return Promise.resolve([]);
  };
  sql.json = (value) => value;
  sql.begin = async (isolation, callback) => {
    assert.equal(isolation, "isolation level read committed");
    return callback(sql);
  };
  return { sql, calls };
}

test("repete apenas nos dias selecionados, incluindo a data final e mudança de ano", async () => {
  const mock = mockDatabase();
  database = mock.sql;
  const response = await POST(request("POST", base));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).count, 4);
  const insert = mock.calls.find((call) => call.query.startsWith("insert"));
  const occurrences = insert.values.find(Array.isArray);
  assert.deepEqual(occurrences.map(({ start_at, end_at }) => [start_at, end_at]), [
    ["2026-12-28T12:00", "2026-12-28T13:00"], ["2026-12-30T12:00", "2026-12-30T13:00"],
    ["2027-01-04T12:00", "2027-01-04T13:00"], ["2027-01-06T12:00", "2027-01-06T13:00"],
  ]);
  assert.ok(mock.calls[0].query.includes("pg_advisory_xact_lock"));
  assert.ok(insert.values.some((value) => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value)));
});

test("bloqueio repetido de dia inteiro cobre cada dia selecionado", async () => {
  const mock = mockDatabase();
  database = mock.sql;
  const response = await POST(request("POST", { ...base, endDate: "2026-12-28", weekdays: [1], allDay: true }));
  assert.equal(response.status, 201);
  const [occurrence] = mock.calls.find((call) => call.query.startsWith("insert")).values.find(Array.isArray);
  assert.equal(occurrence.start_at, "2026-12-28T00:00");
  assert.equal(occurrence.end_at, "2026-12-29T00:00");
});

test("recusa períodos inválidos, dias ausentes e repetições excessivas", async () => {
  for (const body of [
    { ...base, weekdays: [] }, { ...base, weekdays: [1, 1] }, { ...base, weekdays: [7] },
    { ...base, endDate: "2026-12-27" }, { ...base, endTime: "12:00" },
    { ...base, endDate: "2026-12-28", weekdays: [2] },
    { ...base, endDate: "2050-12-31", weekdays: [0, 1, 2, 3, 4, 5, 6] },
  ]) {
    const response = await POST(request("POST", body));
    assert.equal(response.status, 400);
  }
});

test("conflito de qualquer ocorrência rejeita a série inteira", async () => {
  const mock = mockDatabase(true);
  database = mock.sql;
  const response = await POST(request("POST", base));
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /Nenhum bloqueio foi criado/);
  assert.equal(mock.calls.filter((call) => call.query.startsWith("insert")).length, 1);
});

test("remoção diferencia uma ocorrência de toda a série", async () => {
  for (const scope of ["occurrences", "series"]) {
    const mock = mockDatabase();
    database = mock.sql;
    const response = await DELETE(request("DELETE", { ids: ["11111111-1111-4111-8111-111111111111"], scope }));
    assert.equal(response.status, 200);
    assert.equal(mock.calls[0].query.includes("where series_id in"), scope === "series");
  }
});
