import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = readFileSync(new URL("../src/app/api/portal-clientes/sugestoes/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loadedModule = { exports: {} };
let database;
new Function("require", "module", "exports", code)(
  (name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : require(name),
  loadedModule, loadedModule.exports,
);
const { GET } = loadedModule.exports;

test("sugestões incluem cadastros e atendimentos antigos sem cadastro", async () => {
  const queries = [];
  database = async (strings, ...values) => {
    queries.push({ text: strings.join("?"), values });
    return queries.length === 1
      ? [{ id: "c1", code: "1", name: "Ana Alves", phone: "", email: "", birthDate: null, notes: "" }]
      : [{ id: "a1", name: "Ana Beatriz", phone: "", email: "", birthDate: null, notes: "", date: "2026-01-01" }];
  };
  const response = await GET(new Request("http://localhost/api/portal-clientes/sugestoes?q=Ana"));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.deepEqual(result.clients.map((client) => client.name), ["Ana Alves", "Ana Beatriz"]);
  assert.equal(result.clients[1].legacyAppointmentId, "a1");
  assert.equal(result.hasMore, false);
  assert.match(queries[0].text, /exists\s*\(/);
  assert.match(queries[0].text, /companion_client_id = c\.id/);
  assert.match(queries[0].text, /America\/Sao_Paulo/);
  assert.match(queries[1].text, /a\.client_id is null/);
  assert.match(queries[1].text, /not exists/);
});

test("busca curta é rejeitada e resultados excedentes são sinalizados", async () => {
  assert.equal((await GET(new Request("http://localhost/api/portal-clientes/sugestoes?q=A"))).status, 400);
  let count = 0;
  database = async () => ++count === 1
    ? Array.from({ length: 51 }, (_, index) => ({ id: String(index), code: String(index), name: `Ana ${index}`, phone: "", email: "", birthDate: null, notes: "" }))
    : [];
  const result = await (await GET(new Request("http://localhost/api/portal-clientes/sugestoes?q=Ana"))).json();
  assert.equal(result.clients.length, 50);
  assert.equal(result.hasMore, true);
});
