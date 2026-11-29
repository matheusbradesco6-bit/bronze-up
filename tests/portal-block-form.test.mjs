import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/block-agenda-form.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
let states = [];
let stateIndex = 0;
const react = {
  useState(initial) {
    const index = stateIndex++;
    if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
    return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
  },
  useRef: (initial) => ({ current: initial }),
};
const jsx = (type, props) => ({ type, props });
const loadedModule = { exports: {} };
const localRequire = (name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  return { __esModule: true, default: () => null };
};
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
const BlockAgendaForm = loadedModule.exports.default;

function find(element, predicate) {
  if (!element || typeof element !== "object") return null;
  if (predicate(element)) return element;
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const result = find(child, predicate);
    if (result) return result;
  }
  return null;
}

test("seleção de dias exige escolha e envia repetição semanal com horário e data final", async () => {
  const original = { fetch: globalThis.fetch, FormData: globalThis.FormData };
  const sent = [];
  let saved = 0;
  globalThis.fetch = async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({}) };
  };
  globalThis.FormData = class {
    get(name) { return { endDate: "2027-01-31", startHour: "12", startMinute: "00", endHour: "13", endMinute: "00", reason: "Almoço" }[name]; }
  };
  try {
    states = [];
    const render = () => {
      stateIndex = 0;
      return BlockAgendaForm({ date: "2027-01-01", time: "12:00", onClose() {}, onSavingChange() {}, onSaved: () => { saved++; } });
    };
    let tree = render();
    find(tree, (element) => element.props?.id === "block-frequency").props.onChange({ target: { value: "custom" } });
    tree = render();
    await tree.props.onSubmit({ preventDefault() {}, currentTarget: {} });
    assert.equal(sent.length, 0);
    tree = render();
    assert.equal(find(tree, (element) => element.props?.role === "alert").props.children, "Selecione ao menos um dia da semana para repetir.");
    find(tree, (element) => element.type === "button" && element.props.children === "Segunda").props.onClick();
    tree = render();
    find(tree, (element) => element.type === "button" && element.props.children === "Quarta").props.onClick();
    tree = render();
    assert.equal(find(tree, (element) => element.type === "button" && element.props.children === "Segunda").props["aria-pressed"], true);
    await tree.props.onSubmit({ preventDefault() {}, currentTarget: {} });
    assert.deepEqual(sent[0], { startDate: "2027-01-01", endDate: "2027-01-31", allDay: false, startTime: "12:00", endTime: "13:00", reason: "Almoço", weekdays: [1, 3] });
    assert.equal(saved, 1);
  } finally {
    Object.assign(globalThis, original);
  }
});

test("frequências predefinidas enviam os dias corretos e único não repete", async () => {
  const original = { fetch: globalThis.fetch, FormData: globalThis.FormData };
  const sent = [];
  globalThis.fetch = async (_url, options) => {
    sent.push(JSON.parse(options.body));
    return { ok: true, json: async () => ({}) };
  };
  globalThis.FormData = class {
    get(name) { return { endDate: "2027-01-31", startHour: "12", startMinute: "00", endHour: "13", endMinute: "00", reason: "Almoço" }[name]; }
  };
  try {
    states = [];
    const render = () => {
      stateIndex = 0;
      return BlockAgendaForm({ date: "2027-01-01", time: "12:00", onClose() {}, onSavingChange() {}, onSaved() {} });
    };
    for (const [frequency, expected] of [
      ["tuesday-saturday", [2, 3, 4, 5, 6]],
      ["monday-saturday", [1, 2, 3, 4, 5, 6]],
      ["single", undefined],
    ]) {
      let tree = render();
      find(tree, (element) => element.props?.id === "block-frequency").props.onChange({ target: { value: frequency } });
      tree = render();
      await tree.props.onSubmit({ preventDefault() {}, currentTarget: {} });
      assert.deepEqual(sent.at(-1).weekdays, expected);
    }

    let tree = render();
    find(tree, (element) => element.props?.id === "block-frequency").props.onChange({ target: { value: "tuesday-saturday" } });
    tree = render();
    find(tree, (element) => element.type === "button" && element.props.children === "Domingo").props.onClick();
    tree = render();
    assert.equal(find(tree, (element) => element.props?.id === "block-frequency").props.value, "custom");
    await tree.props.onSubmit({ preventDefault() {}, currentTarget: {} });
    assert.deepEqual(sent.at(-1).weekdays, [2, 3, 4, 5, 6, 0]);
  } finally {
    Object.assign(globalThis, original);
  }
});
