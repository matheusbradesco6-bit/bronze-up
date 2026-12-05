import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX };
const messagesModule = { exports: {} };
const messagesCode = ts.transpileModule(readFileSync(new URL("../src/app/portal-agendamentos/automatic-message.ts", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("module", "exports", messagesCode)(messagesModule, messagesModule.exports);
let states = [];
let index = 0;
let effects = [];
const react = {
  useState(initial) {
    const position = index++;
    if (!(position in states)) states[position] = typeof initial === "function" ? initial() : initial;
    return [states[position], (next) => { states[position] = typeof next === "function" ? next(states[position]) : next; }];
  },
  useRef: () => ({ current: { showModal() {}, close() {} } }),
  useEffect: (callback) => { effects.push(callback); },
};
const jsx = (type, props) => ({ type, props });
const componentModule = { exports: {} };
const componentCode = ts.transpileModule(readFileSync(new URL("../src/app/portal-agendamentos/after-booking-message.tsx", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("require", "module", "exports", componentCode)((name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "./automatic-message") return messagesModule.exports;
  throw new Error(`Dependência inesperada: ${name}`);
}, componentModule, componentModule.exports);

function find(element, predicate) {
  if (!element || typeof element !== "object") return null;
  if (Array.isArray(element)) {
    for (const child of element) {
      const result = find(child, predicate);
      if (result) return result;
    }
    return null;
  }
  return predicate(element) ? element : find(element.props?.children, predicate);
}

async function loadWith(fetchMock, savedAppointment) {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  globalThis.fetch = fetchMock;
  globalThis.window = { setTimeout, clearTimeout };
  try {
    states = [];
    effects = [];
    const render = () => { index = 0; effects = []; return componentModule.exports.default({ savedId: "id-salvo", savedAppointment, onClose() {} }); };
    render();
    const cleanups = effects.map((effect) => effect());
    await new Promise((resolve) => setImmediate(resolve));
    const tree = render();
    cleanups.forEach((cleanup) => cleanup?.());
    return tree;
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
  }
}

test("consulta o modelo e o agendamento salvo para mostrar a mensagem final", async () => {
  const requests = [];
  const tree = await loadWith(async (url) => {
    requests.push(url);
    return { ok: true, json: async () => url.includes("portal-agendamentos")
      ? { appointment: { customerName: "Ana", companionName: "Bia", date: "2026-12-10", time: "10:15", services: [{ name: "Sunray" }] } }
      : { messages: [{ kind: "after_booking", content: "{nome}: {data} {horario} {protocolo}" }] } };
  });
  assert.deepEqual(requests, ["/api/portal-agendamentos?id=id-salvo", "/api/portal-mensagens-automaticas"]);
  assert.equal(find(tree, (element) => element.props?.id === "after-booking-preview").props.value, "Ana e Bia: 10/12/2026 10:15 Sunray");
});

test("usa os dados confirmados no salvamento sem consultar novamente o agendamento", async () => {
  const requests = [];
  const appointment = { customerName: "Ana", companionName: "Bia", date: "2026-12-10", time: "10:15", services: [{ name: "Sunray" }] };
  const tree = await loadWith(async (url) => {
    requests.push(url);
    return { ok: true, json: async () => ({ messages: [{ kind: "after_booking", content: "{nome}: {data} {horario} {protocolo}" }] }) };
  }, appointment);
  assert.deepEqual(requests, ["/api/portal-mensagens-automaticas"]);
  assert.equal(find(tree, (element) => element.props?.id === "after-booking-preview").props.value, "Ana e Bia: 10/12/2026 10:15 Sunray");
});

test("não apresenta mensagem quando os dados retornados pelo salvamento são inválidos", async () => {
  const tree = await loadWith(async () => { throw new Error("Não deveria consultar"); }, { customerName: "Ana" });
  assert.match(find(tree, (element) => element.props?.role === "alert").props.children, /Resposta inválida/);
});

test("falha na consulta informa o erro sem apagar a confirmação do agendamento", async () => {
  const tree = await loadWith(async () => ({ ok: false }));
  assert.equal(find(tree, (element) => element.type === "h2").props.children, "Agendamento salvo");
  assert.match(find(tree, (element) => element.props?.role === "alert").props.children, /Não foi possível carregar/);
  assert.equal(find(tree, (element) => element.type === "button" && element.props.children === "Copiar mensagem"), null);
});
