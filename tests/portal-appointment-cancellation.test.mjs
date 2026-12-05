import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
const packageSource = readFileSync(new URL("../src/app/portal-agendamentos/portal-package-session.ts", import.meta.url), "utf8");
const packageCode = ts.transpileModule(packageSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const packageModule = { exports: {} };
new Function("require", "module", "exports", packageCode)(require, packageModule, packageModule.exports);
const messageSource = readFileSync(new URL("../src/app/portal-agendamentos/automatic-message.ts", import.meta.url), "utf8");
const messageCode = ts.transpileModule(messageSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const messageModule = { exports: {} };
new Function("require", "module", "exports", messageCode)(require, messageModule, messageModule.exports);
const source = readFileSync(new URL("../src/app/api/portal-agendamentos/route.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
const localRequire = (name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : name === "@/app/portal-agendamentos/portal-package-session" ? packageModule.exports : name === "@/app/portal-agendamentos/automatic-message" ? messageModule.exports : require(name);
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
const { DELETE } = loadedModule.exports;
const id = "11111111-1111-4111-8111-111111111111";

function request(ids) {
  return new Request("http://localhost/api/portal-agendamentos", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }),
  });
}

function mockDatabase(unlinked, failInsert = false) {
  const calls = [];
  const tx = (strings, ...values) => {
    if (Array.isArray(strings) && !("raw" in strings)) return strings;
    const query = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push({ query, values });
    if (query.startsWith("select customer_name")) return Promise.resolve(unlinked);
    if (query.startsWith("insert into public.portal_clients") && failInsert) {
      return Promise.reject(Object.assign(new Error("duplicate phone"), { code: "23505" }));
    }
    if (query.startsWith("delete from public.portal_appointments")) return Promise.resolve([{ id }]);
    return Promise.resolve([]);
  };
  return { calls, begin: async (_isolation, callback) => callback(tx) };
}

test("remove agendamento vinculado sem apagar o cadastro da cliente", async () => {
  database = mockDatabase([]);
  const response = await DELETE(request([id]));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: 1 });
  assert.equal(database.calls.filter(({ query }) => query.startsWith("insert")).length, 0);
  assert.equal(database.calls.filter(({ query }) => query.startsWith("delete")).length, 1);
  assert.ok(database.calls.every(({ query }) => !query.startsWith("delete from public.portal_clients")));
});

test("preserva dados de agendamento antigo sem cliente vinculada antes de excluir", async () => {
  database = mockDatabase([{
    customer_name: "Cliente fictícia",
    customer_phone: "11999999999",
    customer_email: "teste@example.com",
    customer_birth_date: "1990-01-01",
    notes: "Observação fictícia",
  }]);
  const response = await DELETE(request([id]));
  assert.equal(response.status, 200);
  const insert = database.calls.find(({ query }) => query.startsWith("insert"));
  assert.ok(insert);
  assert.deepEqual(insert.values.slice(1), ["Cliente fictícia", "11999999999", "teste@example.com", "1990-01-01", "Observação fictícia"]);
  assert.ok(database.calls.findIndex(({ query }) => query.startsWith("insert")) < database.calls.findIndex(({ query }) => query.startsWith("delete")));
});

test("não exclui quando não é possível preservar o cadastro", async () => {
  database = mockDatabase([{ customer_name: "Cliente fictícia", customer_phone: "11999999999", customer_email: "", customer_birth_date: null, notes: "" }], true);
  const response = await DELETE(request([id]));
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /preservar os dados da cliente/);
  assert.equal(database.calls.some(({ query }) => query.startsWith("delete")), false);
});
