import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/machine-calendar.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const loadedModule = { exports: {} };
const jsx = (type, props) => ({ type, props });
const localRequire = (name) => {
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "react") return { useMemo: (callback) => callback() };
  if (name === "./calendar-hours") return { calendarStartMinutes: 480, calendarEndMinutes: 600, calendarHours: [8, 9] };
  if (name === "./portal-appointment") return { localDateString: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` };
  return { __esModule: true, default: () => null };
};
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
const { MachineCalendar } = loadedModule.exports;

function elements(element, predicate) {
  if (!element || typeof element !== "object") return [];
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, predicate));
  const children = element.props?.children;
  return [...(predicate(element) ? [element] : []), ...(Array.isArray(children) ? children : [children]).flatMap((child) => elements(child, predicate))];
}

function render(blocks) {
  return MachineCalendar({ date: new Date(2026, 10, 29), appointments: [], blocks, blocksUnavailable: false, suggestionsUnavailable: true, onSlot() {}, canceling: false, onCancel() {}, onEdit() {} });
}

test("dia inteiro mostra uma única folga e mantém horários bloqueados nas duas máquinas", () => {
  const tree = render([{ id: "block", start: "2026-11-29T00:00", end: "2026-11-30T00:00", allDay: true, reason: "Descanso" }]);
  const watermarks = elements(tree, (element) => element.props?.children === "FOLGA");
  assert.equal(watermarks.length, 1);
  assert.equal(elements(tree, (element) => element.props?.["aria-label"] === "Folga: Descanso").length, 1);
  const slots = elements(tree, (element) => element.type === "button");
  assert.equal(slots.length, 16);
  assert.ok(slots.every((slot) => slot.props.disabled));
});

test("bloqueio parcial mantém indicação de horário sem marcar o dia inteiro como folga", () => {
  const tree = render([{ id: "block", start: "2026-11-29T08:00", end: "2026-11-29T08:15", allDay: false, reason: "Almoço" }]);
  assert.equal(elements(tree, (element) => element.props?.children === "FOLGA").length, 0);
  assert.equal(elements(tree, (element) => element.props?.children === "Almoço").length, 2);
  const slots = elements(tree, (element) => element.type === "button");
  assert.equal(slots.filter((slot) => slot.props.disabled).length, 2);
});
