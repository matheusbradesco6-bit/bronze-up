import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const packageSource = readFileSync(new URL("../src/app/portal-agendamentos/portal-package-session.ts", import.meta.url), "utf8");
const packageCode = ts.transpileModule(packageSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const packageModule = { exports: {} };
new Function("require", "module", "exports", packageCode)(require, packageModule, packageModule.exports);
const source = readFileSync(new URL("../src/app/api/portal-clientes/ficha/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const loadedModule = { exports: {} };
let database;
new Function("require", "module", "exports", code)(
  (name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : name === "@/app/portal-agendamentos/portal-package-session" ? packageModule.exports : require(name),
  loadedModule, loadedModule.exports,
);
const { GET } = loadedModule.exports;
const id = "11111111-1111-4111-8111-111111111111";

test("ficha consulta cadastro e agendamentos vinculados ou antigos pelo telefone", async () => {
  const queries = [];
  database = async (strings, ...values) => {
    queries.push({ text: strings.join("?"), values });
    return queries.length === 1
      ? [{ id, code: "1", name: "Cliente", phone: "11999999999", email: "", birthDate: null, notes: "", skinType: "parda" }]
      : [{ id: "a", date: "2030-01-03", time: "09:00", durationMinutes: 75, moonBath: false, depositCents: null, otherParticipant: null, services: [{ id: "s", name: "Sunray" }], notes: "Observação" }];
  };
  const response = await GET(new Request(`http://localhost/api/portal-clientes/ficha?id=${id}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.equal(result.appointments[0].notes, "Observação");
  assert.equal(result.client.skinType, "parda");
  assert.match(queries[0].text, /skin_type as "skinType"/);
  assert.match(queries[1].text, /a\.client_id=c\.id or a\.companion_client_id=c\.id/);
  assert.match(queries[1].text, /a\.client_id is null/);
  assert.match(queries[1].text, /c\.phone_key is not null/);
  assert.deepEqual(queries[1].values, [id]);
});

test("ficha rejeita identificação inválida e informa cliente inexistente", async () => {
  assert.equal((await GET(new Request("http://localhost/api/portal-clientes/ficha?id=inválido"))).status, 400);
  database = async () => [];
  assert.equal((await GET(new Request(`http://localhost/api/portal-clientes/ficha?id=${id}`))).status, 404);
});
