import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
const source = readFileSync(new URL("../src/app/api/portal-agendamentos/mensagens/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
new Function("require", "module", "exports", code)((name) => {
  if (name === "@/lib/database") return { getDatabaseClient: () => database };
  if (name === "@/app/portal-agendamentos/automatic-message") return { isAutomaticMessageKey: (value) => ["after_booking", "confirmation", "after_tan"].includes(value) };
  return require(name);
}, loaded, loaded.exports);
const { PATCH } = loaded.exports;
const appointmentId = "11111111-1111-4111-8111-111111111111";
const request = (body) => new Request("http://localhost/api/portal-agendamentos/mensagens", {
  method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

test("salva o estado pedido para a etapa correta e retorna o checklist persistido", async () => {
  const calls = [];
  database = async (strings, ...values) => {
    calls.push({ query: strings.join("?"), values });
    return [{ automatic_message_status: { after_booking: true, confirmation: false, after_tan: false } }];
  };
  const response = await PATCH(request({ id: appointmentId, kind: "after_booking", sent: true }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { messageStatus: { after_booking: true, confirmation: false, after_tan: false } });
  assert.match(calls[0].query, /jsonb_set\(automatic_message_status/);
  assert.deepEqual(calls[0].values, ["after_booking", true, appointmentId]);
});

test("permite desmarcar, retorna 404 para agendamento ausente e valida antes do banco", async () => {
  database = async () => [];
  assert.equal((await PATCH(request({ id: appointmentId, kind: "confirmation", sent: false }))).status, 404);
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const body of [
    { id: "inválido", kind: "after_booking", sent: true },
    { id: appointmentId, kind: "unknown", sent: true },
    { id: appointmentId, kind: "after_tan", sent: "true" },
  ]) assert.equal((await PATCH(request(body))).status, 400);
});

test("informa indisponibilidade de banco sem sucesso simulado", async () => {
  database = null;
  assert.equal((await PATCH(request({ id: appointmentId, kind: "after_tan", sent: true }))).status, 503);
});
