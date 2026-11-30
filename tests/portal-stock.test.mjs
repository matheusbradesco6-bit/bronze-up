import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
let database;
function loadRoute(path) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loadedModule = { exports: {} };
  new Function("require", "module", "exports", code)((name) => name === "@/lib/database" ? { getDatabaseClient: () => database } : require(name), loadedModule, loadedModule.exports);
  return loadedModule.exports;
}
const { GET, POST, PATCH } = loadRoute("../src/app/api/portal-estoque/route.ts");
const { POST: createCategory } = loadRoute("../src/app/api/portal-estoque/categorias/route.ts");
const { GET: getPhoto } = loadRoute("../src/app/api/portal-estoque/foto/route.ts");
const id = "017bab5e-2d15-4000-8000-000000000001";
const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aX8AAAAASUVORK5CYII=";

function request(method, body) {
  return new Request("http://localhost/api/portal-estoque", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

test("consulta produtos e últimas movimentações", async () => {
  let call = 0;
  database = async () => {
    call++;
    if (call === 1) return [{ id, name: "Óleo", category: "Bronze", quantity: 2, unit_price_cents: 1250, has_photo: true, last_kind: "cadastro", last_at: "2026-11-30T12:00:00Z" }];
    if (call === 2) return [{ id: "1", product_name: "Óleo", kind: "cadastro", quantity: 2, created_at: "2026-11-30T12:00:00Z" }];
    return [{ name: "Bronze" }, { name: "Higiene" }];
  };
  const response = await GET();
  assert.deepEqual(await response.json(), {
    products: [{ id, name: "Óleo", category: "Bronze", quantity: 2, unitPriceCents: 1250, hasPhoto: true, lastKind: "cadastro", lastAt: "2026-11-30T12:00:00Z" }],
    movements: [{ id: "1", productName: "Óleo", kind: "cadastro", quantity: 2, createdAt: "2026-11-30T12:00:00Z" }],
    categories: ["Bronze", "Higiene"],
  });
});

test("cadastra produto e movimento inicial em uma única operação", async () => {
  let call;
  database = async (strings, ...values) => { call = { query: strings.join("?"), values }; return []; };
  const response = await POST(request("POST", { name: " Óleo ", category: " Bronze ", quantity: 2, unitPriceCents: 1250 }));
  assert.equal(response.status, 201);
  assert.match((await response.json()).id, /^[0-9a-f-]{36}$/);
  assert.match(call.query, /with category as[\s\S]*insert into public\.portal_stock_categories[\s\S]*insert into public\.portal_stock_products[\s\S]*insert into public\.portal_stock_movements/);
  assert.equal(call.values[0], "Bronze");
  assert.deepEqual(call.values.slice(2), ["Óleo", 2, 1250, null]);
});

test("salva foto opcional e rejeita imagem inválida ou maior que 1 MB", async () => {
  const product = { name: "Óleo", category: "Bronze", quantity: 1, unitPriceCents: 100 };
  let values;
  database = async (strings, ...params) => { values = params; return []; };
  assert.equal((await POST(request("POST", { ...product, photo }))).status, 201);
  assert.equal(values.at(-1), photo);
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const invalid of ["data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64,YWJj", "data:image/png;base64," + "A".repeat(1398144), 123]) {
    assert.equal((await POST(request("POST", { ...product, photo: invalid }))).status, 400);
  }
});

test("serve a foto salva e responde quando ela não existe", async () => {
  database = async () => [{ photo_data: photo }];
  const response = await getPhoto(new Request(`http://localhost/api/portal-estoque/foto?id=${id}`));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(photo.split(",")[1], "base64"));
  database = async () => [{ photo_data: null }];
  assert.equal((await getPhoto(new Request(`http://localhost/api/portal-estoque/foto?id=${id}`))).status, 404);
  assert.equal((await getPhoto(new Request("http://localhost/api/portal-estoque/foto?id=inválido"))).status, 400);
});

test("cria categoria sem produto e rejeita duplicatas ou nome vazio", async () => {
  let call;
  database = async (strings, ...values) => { call = { query: strings.join("?"), values }; return [{ name: "Higiene" }]; };
  let response = await createCategory(request("POST", { name: " Higiene " }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { name: "Higiene" });
  assert.match(call.query, /on conflict \(lower\(name\)\) do nothing/);
  assert.deepEqual(call.values, ["Higiene"]);
  database = async () => [];
  response = await createCategory(request("POST", { name: "higiene" }));
  assert.equal(response.status, 409);
  assert.equal((await createCategory(request("POST", { name: " " }))).status, 400);
});

test("rejeita produto incompleto, quantidade fracionada ou preço inválido", async () => {
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const body of [
    { name: " ", category: "Bronze", quantity: 1, unitPriceCents: 10 },
    { name: "Óleo", category: "", quantity: 1, unitPriceCents: 10 },
    { name: "Óleo", category: "Bronze", quantity: 1.5, unitPriceCents: 10 },
    { name: "Óleo", category: "Bronze", quantity: 1, unitPriceCents: -1 },
  ]) assert.equal((await POST(request("POST", body))).status, 400);
});

test("retira a quantidade escolhida atomicamente e rejeita estoque insuficiente", async () => {
  let call;
  database = async (strings, ...values) => { call = { query: strings.join("?"), values }; return [{ product_id: id }]; };
  let response = await PATCH(request("PATCH", { id, quantity: 3 }));
  assert.deepEqual(await response.json(), { id });
  assert.match(call.query, /set quantity = quantity - \?[\s\S]*quantity >= \?[\s\S]*'saida', \?/);
  assert.deepEqual(call.values, [3, id, 3, 3]);
  response = await PATCH(request("PATCH", { id }));
  assert.equal(response.status, 200);
  assert.deepEqual(call.values, [1, id, 1, 1]);
  database = async () => [];
  response = await PATCH(request("PATCH", { id, quantity: 3 }));
  assert.equal(response.status, 409);
  assert.equal((await PATCH(request("PATCH", { id: "inválido" }))).status, 400);
  database = () => { throw new Error("Não deve consultar o banco"); };
  for (const quantity of [0, -1, 1.5, 1000001, "2", null]) {
    assert.equal((await PATCH(request("PATCH", { id, quantity }))).status, 400);
  }
});
