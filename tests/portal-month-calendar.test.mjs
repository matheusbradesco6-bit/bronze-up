import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/month-calendar.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const loaded = { exports: {} };
const jsx = (type, props) => ({ type, props });
class Element {
  constructor(inButton = false) { this.inButton = inButton; }
  closest(selector) { return selector === "button" && this.inButton ? this : null; }
}
new Function("require", "module", "exports", "Element", code)((name) => {
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "./portal-appointment") return {
    localDateString: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
  };
  return { __esModule: true, default: () => null };
}, loaded, loaded.exports, Element);

function elements(element, predicate) {
  if (!element || typeof element !== "object") return [];
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, predicate));
  return [...(predicate(element) ? [element] : []), ...elements(element.props?.children, predicate)];
}

test("clicar na área de um dia ou no número seleciona a data correta", () => {
  const selected = [];
  const tree = loaded.exports.default({ selectedDate: new Date(2026, 11, 4), appointments: [], blocks: [], onDay: (date) => selected.push(date), canceling: false, onCancel() {}, onEdit() {} });
  const cell = elements(tree, (element) => element.type === "article" && element.props["aria-label"] === "Dia 05/12/2026")[0];
  const button = elements(cell, (element) => element.type === "button")[0];
  cell.props.onClick({ target: new Element() });
  button.props.onClick();
  cell.props.onClick({ target: new Element(true) });
  assert.deepEqual(selected.map((date) => [date.getFullYear(), date.getMonth(), date.getDate()]), [[2026, 11, 5], [2026, 11, 5]]);
});

test("cliques nos botões de edição e cancelamento não abrem o dia", () => {
  const selected = [];
  const tree = loaded.exports.default({ selectedDate: new Date(2026, 11, 4), appointments: [], blocks: [], onDay: (date) => selected.push(date), canceling: false, onCancel() {}, onEdit() {} });
  const cell = elements(tree, (element) => element.type === "article" && element.props["aria-label"] === "Dia 04/12/2026")[0];
  cell.props.onClick({ target: new Element(true) });
  assert.equal(selected.length, 0);
});
