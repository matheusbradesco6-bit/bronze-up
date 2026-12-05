import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 };
const typesModule = { exports: {} };
const typesCode = ts.transpileModule(readFileSync(new URL("../src/app/portal-agendamentos/automatic-message.ts", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("require", "module", "exports", typesCode)(require, typesModule, typesModule.exports);
let database;
const routeModule = { exports: {} };
const routeCode = ts.transpileModule(readFileSync(new URL("../src/app/api/portal-mensagens-automaticas/route.ts", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("require", "module", "exports", routeCode)((name) => {
  if (name === "@/lib/database") return { getDatabaseClient: () => database };
  if (name === "@/app/portal-agendamentos/automatic-message") return typesModule.exports;
  return require(name);
}, routeModule, routeModule.exports);
const { GET, PUT } = routeModule.exports;
const put = (body) => new Request("http://localhost/api/portal-mensagens-automaticas", {
  method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

test("consulta os textos cadastrados e informa ausência de banco", async () => {
  database = async () => [{ kind: "confirmation", content: "Olá!", version: 2 }];
  const response = await GET();
  assert.deepEqual(await response.json(), { messages: [{ kind: "confirmation", content: "Olá!", version: 2 }] });
  assert.equal(response.headers.get("cache-control"), "no-store");
  database = null;
  assert.equal((await GET()).status, 503);
});

test("cria e atualiza cada tipo com controle de versão, sem sobrescrever edições concorrentes", async () => {
  const calls = [];
  database = async (strings, ...values) => { calls.push({ query: strings.join("?"), values }); return [{ version: calls.length }]; };
  assert.deepEqual(await (await PUT(put({ kind: "after_booking", content: "Primeira\nlinha", version: 0 }))).json(), { version: 1 });
  assert.match(calls[0].query, /on conflict \(kind\) do nothing/);
  assert.deepEqual(calls[0].values, ["after_booking", "Primeira\nlinha"]);
  assert.deepEqual(await (await PUT(put({ kind: "after_booking", content: "Texto alterado", version: 1 }))).json(), { version: 2 });
  assert.match(calls[1].query, /where kind = \? and version = \?/);
  assert.deepEqual(calls[1].values, ["Texto alterado", "after_booking", 1]);
  database = async () => [];
  assert.equal((await PUT(put({ kind: "after_booking", content: "Texto", version: 1 }))).status, 409);
  assert.equal((await PUT(put({ kind: "after_booking", content: "Texto", version: 0 }))).status, 409);
});

test("rejeita tipos, textos e versões inválidos antes de acessar o banco", async () => {
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const body of [
    { kind: "other", content: "x", version: 0 },
    { kind: "confirmation", content: "x".repeat(5001), version: 0 },
    { kind: "after_tan", content: "x", version: -1 },
    { kind: "after_tan", content: "x", version: 2147483647 },
  ]) assert.equal((await PUT(put(body))).status, 400);
});
