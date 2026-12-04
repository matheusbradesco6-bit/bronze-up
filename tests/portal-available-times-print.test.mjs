import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/available-times-panel.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
let states = [];
let stateIndex = 0;
let closeCalls = 0;
const react = {
  useState(initial) {
    const index = stateIndex++;
    if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
    return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
  },
  useRef: () => ({ current: { close: () => { closeCalls++; } } }),
  useEffect: () => {},
  useMemo: (callback) => callback(),
};
const jsx = (type, props) => ({ type, props });
const availability = { sunray: ["09:00"], fiorini: ["09:00"], unidentified: false };
const loaded = { exports: {} };
new Function("require", "module", "exports", code)((name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "./available-times") return { calculateAgendaSuggestions: () => availability };
  if (name === "./portal-appointment") return { localDateString: () => "2026-12-05" };
  if (name === "lucide-react") return {};
  return { __esModule: true, default: () => null };
}, loaded, loaded.exports);

function find(element, predicate) {
  if (!element || typeof element !== "object") return null;
  if (predicate(element)) return element;
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = find(child, predicate);
    if (found) return found;
  }
  return null;
}

test("modo de print abre e fecha, sem mostrar horários após falha", () => {
  states = [{ key: "2026-12-05-false", appointments: [], blocks: [] }];
  closeCalls = 0;
  const render = () => {
    stateIndex = 0;
    return loaded.exports.default({ date: new Date("2026-12-05T12:00:00Z"), moonBath: false, demoMode: true, onDateChange() {} });
  };
  let tree = render();
  const open = find(tree, (element) => element.type === "button" && Array.isArray(element.props?.children)
    && element.props.children.some((child) => typeof child === "string" && child.includes("Preparar para print")));
  assert.ok(open);
  assert.equal(open.props.disabled, false);
  open.props.onClick();
  tree = render();
  let dialog = find(tree, (element) => element.type === "dialog" && element.props?.["aria-label"] === "Imagem pronta para print");
  assert.ok(dialog);
  assert.ok(find(dialog, (element) => element.type === "button" && element.props?.["aria-label"] === "Fechar modo de print"));

  states[0] = null;
  states[1] = "Não foi possível verificar os horários.";
  tree = render();
  dialog = find(tree, (element) => element.type === "dialog");
  assert.ok(find(dialog, (element) => element.props?.role === "alert"));
  assert.equal(find(dialog, (element) => element.props?.times === availability), null);
  find(dialog, (element) => element.props?.["aria-label"] === "Fechar modo de print").props.onClick();
  assert.equal(closeCalls, 1);
  dialog.props.onClose();
  assert.equal(find(render(), (element) => element.type === "dialog"), null);
});
