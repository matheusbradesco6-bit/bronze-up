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
const react = {
  useState(initial) {
    const position = index++;
    if (!(position in states)) states[position] = typeof initial === "function" ? initial() : initial;
    return [states[position], (next) => { states[position] = typeof next === "function" ? next(states[position]) : next; }];
  },
};
const jsx = (type, props) => ({ type, props });
const componentModule = { exports: {} };
const clipboardNavigator = { clipboard: undefined };
const componentCode = ts.transpileModule(readFileSync(new URL("../src/app/portal-agendamentos/appointment-message-actions.tsx", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("require", "module", "exports", "navigator", componentCode)((name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "./automatic-message") return messagesModule.exports;
  if (name === "./portal-appointment") return {};
  throw new Error(`Dependência inesperada: ${name}`);
}, componentModule, componentModule.exports, clipboardNavigator);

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

const appointment = {
  id: "appointment-id", customerName: "Ana", companionName: "Bia",
  date: "2026-12-10", time: "10:15", services: [{ name: "Sunray" }],
};

function render(onStatusChange, demoMessages) {
  index = 0;
  return componentModule.exports.default({ appointment, onStatusChange, demoMessages });
}

test("copiar busca o modelo, personaliza a mensagem e marca a etapa", async () => {
  const oldFetch = globalThis.fetch;
  const oldClipboard = clipboardNavigator.clipboard;
  const copied = [];
  const updated = [];
  appointment.messageStatus = { after_booking: false, confirmation: false, after_tan: false };
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ messages: [{ kind: "confirmation", content: "Olá {nome}, {data} às {horario}: {protocolo}", version: 1 }] }),
  });
  clipboardNavigator.clipboard = { writeText: async (text) => copied.push(text) };
  try {
    states = [];
    let tree = render(async (...args) => {
      updated.push(args);
      appointment.messageStatus = { ...appointment.messageStatus, [args[1]]: args[2] };
    });
    await find(tree, (element) => element.type === "button" && element.props["aria-label"].includes("Confirmação")).props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    tree = render(async (...args) => updated.push(args));
    assert.deepEqual(copied, ["Olá Ana e Bia, 10/12/2026 às 10:15: Sunray"]);
    assert.deepEqual(updated, [["appointment-id", "confirmation", true]]);
    assert.equal(find(tree, (element) => element.type === "input" && element.props["aria-label"].includes("Confirmação")).props.checked, true);
  } finally {
    globalThis.fetch = oldFetch;
    clipboardNavigator.clipboard = oldClipboard;
  }
});

test("copiar pós-bronze inclui o nome e marca o checklist", async () => {
  const oldFetch = globalThis.fetch;
  const oldClipboard = clipboardNavigator.clipboard;
  const copied = [];
  appointment.messageStatus = { after_booking: false, confirmation: false, after_tan: false };
  globalThis.fetch = async () => ({
    ok: true,
    json: async () => ({ messages: [{ kind: "after_tan", content: "Obrigada pela visita, {nome}!", version: 1 }] }),
  });
  clipboardNavigator.clipboard = { writeText: async (text) => copied.push(text) };
  try {
    states = [];
    let tree = render(async (id, kind, sent) => {
      appointment.messageStatus = { ...appointment.messageStatus, [kind]: sent };
    });
    await find(tree, (element) => element.type === "button" && element.props["aria-label"].includes("Pós-bronze")).props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    tree = render(async () => {});
    assert.deepEqual(copied, ["Obrigada pela visita, Ana e Bia!"]);
    assert.equal(find(tree, (element) => element.type === "input" && element.props["aria-label"].includes("Pós-bronze")).props.checked, true);
  } finally {
    globalThis.fetch = oldFetch;
    clipboardNavigator.clipboard = oldClipboard;
  }
});

test("na prévia copia cada modelo simulado e marca a etapa sem consultar a API", async () => {
  const oldFetch = globalThis.fetch;
  const oldClipboard = clipboardNavigator.clipboard;
  const copied = [];
  const messages = {
    after_booking: { content: "Olá {nome}: {data}, {horario}, {protocolo}" },
    confirmation: { content: "Confirme, {nome}!" },
    after_tan: { content: "Obrigada, {nome}!" },
  };
  const cases = [
    ["Pós-agendamento", "after_booking", "Olá Ana e Bia: 10/12/2026, 10:15, Sunray"],
    ["Confirmação", "confirmation", "Confirme, Ana e Bia!"],
    ["Pós-bronze", "after_tan", "Obrigada, Ana e Bia!"],
  ];
  globalThis.fetch = async () => { throw new Error("A prévia não deve consultar a API."); };
  clipboardNavigator.clipboard = { writeText: async (text) => copied.push(text) };
  appointment.messageStatus = { after_booking: false, confirmation: false, after_tan: false };
  try {
    for (const [label, kind, expected] of cases) {
      states = [];
      const update = async (id, updatedKind, sent) => {
        assert.equal(updatedKind, kind);
        appointment.messageStatus = { ...appointment.messageStatus, [updatedKind]: sent };
      };
      let tree = render(update, messages);
      find(tree, (element) => element.type === "button" && element.props["aria-label"].includes(label)).props.onClick();
      await new Promise((resolve) => setImmediate(resolve));
      tree = render(update, messages);
      assert.equal(copied.at(-1), expected);
      assert.equal(find(tree, (element) => element.type === "input" && element.props["aria-label"].includes(label)).props.checked, true);
    }
  } finally {
    globalThis.fetch = oldFetch;
    clipboardNavigator.clipboard = oldClipboard;
  }
});

test("marcação manual persiste o estado e falha ao copiar sem modelo", async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ messages: [] }) });
  try {
    states = [];
    const updated = [];
    let tree = render(async (...args) => updated.push(args));
    await find(tree, (element) => element.type === "input" && element.props["aria-label"].includes("Pós-bronze")).props.onChange({ target: { checked: true } });
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(updated, [["appointment-id", "after_tan", true]]);
    states = [];
    tree = render(async () => {});
    await find(tree, (element) => element.type === "button" && element.props["aria-label"].includes("Pós-bronze")).props.onClick();
    await new Promise((resolve) => setImmediate(resolve));
    tree = render(async () => {});
    assert.equal(find(tree, (element) => element.props?.role === "alert").props.children, "Não foi possível encontrar o modelo salvo para esta mensagem.");
  } finally {
    globalThis.fetch = oldFetch;
  }
});
