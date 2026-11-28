import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const modules = new Map();

function loadTypeScript(path) {
  if (modules.has(path)) return modules.get(path);
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loadedModule = { exports: {} };
  const localRequire = (name) => {
    if (name === "@/lib/admin-session") return loadTypeScript("../src/lib/admin-session.ts");
    if (name === "@/lib/portal-session") return loadTypeScript("../src/lib/portal-session.ts");
    return require(name);
  };
  new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
  modules.set(path, loadedModule.exports);
  return loadedModule.exports;
}

const { NextRequest } = require("next/server");
const { POST, DELETE } = loadTypeScript("../src/app/api/acesso-portal/route.ts");
const { isPortalSessionTokenValid, portalSessionCookieName } = loadTypeScript("../src/lib/portal-session.ts");

function request(body) {
  return new NextRequest("http://localhost/api/acesso-portal", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("login não bloqueia tentativas e aceita credenciais corretas sem banco", async (t) => {
  const previousPassword = process.env.BRONZEUP_PORTAL_PASSWORD;
  const previousSecret = process.env.BRONZEUP_PORTAL_SESSION_SECRET;
  const previousDb = process.env.SUPABASE_DB_URL;
  const previousDatabase = process.env.DATABASE_URL;
  t.after(() => {
    for (const [key, value] of Object.entries({
      BRONZEUP_PORTAL_PASSWORD: previousPassword,
      BRONZEUP_PORTAL_SESSION_SECRET: previousSecret,
      SUPABASE_DB_URL: previousDb,
      DATABASE_URL: previousDatabase,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.BRONZEUP_PORTAL_PASSWORD = "senha-ficticia";
  process.env.BRONZEUP_PORTAL_SESSION_SECRET = "segredo-ficticio-para-teste-123456";
  delete process.env.SUPABASE_DB_URL;
  delete process.env.DATABASE_URL;

  for (let i = 0; i < 8; i++) {
    const response = await POST(request({ username: "bronzeup", password: "errada" }));
    assert.equal(response.status, 401);
  }
  const success = await POST(request({ username: "bronzeup", password: "senha-ficticia" }));
  assert.equal(success.status, 200);
  assert.deepEqual(await success.json(), { success: true });
  const cookie = success.cookies.get(portalSessionCookieName);
  assert.ok(cookie);
  assert.equal(await isPortalSessionTokenValid(cookie.value), true);

  const invalid = await POST(request({ username: "bronzeup" }));
  assert.equal(invalid.status, 400);
  const logout = await DELETE();
  assert.equal(logout.cookies.get(portalSessionCookieName)?.value, "");

  delete process.env.BRONZEUP_PORTAL_PASSWORD;
  assert.equal((await POST(request({ username: "bronzeup", password: "senha-ficticia" }))).status, 503);
});
