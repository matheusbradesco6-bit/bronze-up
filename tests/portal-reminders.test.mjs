import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
const source = readFileSync(new URL("../src/app/api/portal-lembretes/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loadedModule = { exports: {} };
new Function("require", "module", "exports", code)((name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : require(name), loadedModule, loadedModule.exports);
const { GET, PUT, PATCH } = loadedModule.exports;

function put(body) {
  return new Request("http://localhost/api/portal-lembretes", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

test("consulta por data e distingue um dia sem lembrete", async () => {
  database = async () => [];
  let response = await GET(new Request("http://localhost/api/portal-lembretes?date=2026-11-30"));
  assert.deepEqual(await response.json(), { content: "", version: 0, acknowledged: false });
  database = async () => [{ content: "Olá", version: 2, acknowledged: true }];
  response = await GET(new Request("http://localhost/api/portal-lembretes?date=2026-11-30"));
  assert.deepEqual(await response.json(), { content: "Olá", version: 2, acknowledged: true });
  assert.equal((await GET(new Request("http://localhost/api/portal-lembretes?date=2026-02-30"))).status, 400);
});

test("salva o texto da data com verificação da versão e detecta conflito", async () => {
  const calls = [];
  database = async (strings, ...values) => { calls.push({ query: strings.join("?"), values }); return [{ version: 2, acknowledged: false }]; };
  let response = await PUT(put({ date: "2026-11-30", content: "Primeira linha\nSegunda linha", version: 1 }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { version: 2, acknowledged: false });
  assert.match(calls[0].query, /where reminder_date = \? and version = \?/);
  assert.match(calls[0].query, /content is distinct from \? then null/);
  assert.deepEqual(calls[0].values, ["Primeira linha\nSegunda linha", "Primeira linha\nSegunda linha", "2026-11-30", 1]);
  database = async () => [];
  response = await PUT(put({ date: "2026-11-30", content: "novo", version: 0 }));
  assert.equal(response.status, 409);
});

test("confirma leitura somente para a versão apresentada", async () => {
  const calls = [];
  database = async (strings, ...values) => { calls.push({ query: strings.join("?"), values }); return [{ version: 2 }]; };
  const request = () => new Request("http://localhost/api/portal-lembretes", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: "2026-11-30", version: 2 }) });
  let response = await PATCH(request());
  assert.deepEqual(await response.json(), { acknowledged: true, version: 2 });
  assert.match(calls[0].query, /where reminder_date = \? and version = \?/);
  assert.deepEqual(calls[0].values, ["2026-11-30", 2]);
  database = async () => [];
  response = await PATCH(request());
  assert.equal(response.status, 409);
});

test("rejeita textos e versões inválidos antes de consultar o banco", async () => {
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const body of [
    { date: "2026-02-30", content: "x", version: 0 },
    { date: "2026-11-30", content: "x".repeat(5001), version: 0 },
    { date: "2026-11-30", content: "x", version: -1 },
  ]) assert.equal((await PUT(put(body))).status, 400);
});
