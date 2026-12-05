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
const refs = new Map();
const react = {
  useState(initial) {
    const position = index++;
    if (!(position in states)) states[position] = typeof initial === "function" ? initial() : initial;
    return [states[position], (next) => { states[position] = typeof next === "function" ? next(states[position]) : next; }];
  },
  useRef(initial) {
    const position = index++;
    if (!refs.has(position)) refs.set(position, { current: initial });
    return refs.get(position);
  },
  useEffect() {},
};
const jsx = (type, props) => ({ type, props });
const clipboard = {};
const componentModule = { exports: {} };
const componentCode = ts.transpileModule(readFileSync(new URL("../src/app/portal-agendamentos/automatic-messages.tsx", import.meta.url), "utf8"), { compilerOptions }).outputText;
new Function("require", "module", "exports", "navigator", componentCode)((name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "./automatic-message") return messagesModule.exports;
  throw new Error(`Dependência inesperada: ${name}`);
}, componentModule, componentModule.exports, { clipboard });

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

function render() {
  index = 0;
  return componentModule.exports.default({ demoMode: true });
}

test("colar insere na seleção, copiar usa o texto atual e salvar continua necessário", async () => {
  states = [];
  refs.clear();
  let copied = "";
  clipboard.readText = async () => "nova";
  clipboard.writeText = async (value) => { copied = value; };
  let tree = render();
  let input = find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_booking");
  input.props.onChange({ target: { value: "Olá antiga!" } });
  tree = render();
  input = find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_booking");
  input.props.ref({ selectionStart: 4, selectionEnd: 10 });
  await find(tree, (element) => element.props?.["aria-label"] === "Colar em Pós-agendamento").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  tree = render();
  assert.equal(find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_booking").props.value, "Olá nova!");
  assert.equal(find(tree, (element) => element.type === "button" && element.props.children === "Salvar pós-agendamento").props.disabled, false);
  await find(tree, (element) => element.props?.["aria-label"] === "Copiar Pós-agendamento").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(copied, "Olá nova!");
});

test("recusa texto longo ou permissão negada sem alterar o conteúdo", async () => {
  states = [];
  refs.clear();
  let tree = render();
  find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_tan").props.onChange({ target: { value: "Original" } });
  tree = render();
  clipboard.readText = async () => "x".repeat(5001);
  await find(tree, (element) => element.props?.["aria-label"] === "Colar em Pós-bronze").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  tree = render();
  assert.equal(find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_tan").props.value, "Original");
  assert.match(find(tree, (element) => element.props?.role === "alert").props.children, /5.000/);
  clipboard.readText = async () => { throw new Error("Permission denied"); };
  await find(tree, (element) => element.props?.["aria-label"] === "Colar em Pós-bronze").props.onClick();
  await new Promise((resolve) => setImmediate(resolve));
  tree = render();
  assert.equal(find(tree, (element) => element.type === "textarea" && element.props.id === "message-after_tan").props.value, "Original");
  assert.match(find(tree, (element) => element.props?.role === "alert").props.children, /permissão/);
});
