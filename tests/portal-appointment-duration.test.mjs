import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/appointment-dialog.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const loadedModule = { exports: {} };
let states = [];
let stateIndex = 0;
const react = {
  useState: (initial) => {
    const index = stateIndex++;
    if (!(index in states)) states[index] = typeof initial === "function" ? initial() : initial;
    return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value; }];
  },
  useRef: (initial) => ({ current: initial }),
  useCallback: (callback) => callback,
  useEffect: () => {},
};
const jsx = (type, props) => ({ type, props });
const localRequire = (name) => {
  if (name === "react") return react;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "lucide-react") return {};
  if (name === "./portal-appointment") return { appointmentDepositText: (cents) => `Sinal: ${cents}` };
  return { __esModule: true, default: () => null };
};
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
const AppointmentDialog = loadedModule.exports.default;

function findElement(element, predicate) {
  if (!element || typeof element !== "object") return null;
  if (predicate(element)) return element;
  const children = element.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

async function submit({ minutes, moonBath, confirmResult = true, editing = true, depositCents = null, changeDeposit, demoMode = false }) {
  const original = { window: globalThis.window, fetch: globalThis.fetch, FormData: globalThis.FormData };
  const confirmations = [];
  const requests = [];
  const saved = [];
  const savedIds = [];
  const simulated = [];
  const savedMessages = [];
  const messageAppointment = { customerName: "Cliente", companionName: null, date: "2026-11-29", time: "08:00", services: [{ name: "Serviço" }] };
  globalThis.window = { confirm: (message) => { confirmations.push(message); return confirmResult; } };
  globalThis.fetch = async (_url, options) => {
    requests.push({ method: options.method, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ id: "appointment-id", messageAppointment }) };
  };
  globalThis.FormData = class {
    get(name) { return { customerName: "Cliente", date: "2026-11-29", time: "08:00", moonBath }[name] ?? null; }
    getAll(name) { return name === "serviceIds" ? [demoMode ? "demo-sunray" : "service-id"] : []; }
  };
  try {
    states = [];
    const props = {
      date: "2026-11-29", time: "08:00", onClose() {}, onBlockSaved() {},
      demoMode,
      onSaved: (date, appointment, id, message) => { saved.push(date); if (appointment) simulated.push(appointment); if (id) savedIds.push(id); if (message) savedMessages.push(message); },
      ...(editing ? { editing: { id: "appointment-id", durationMinutes: minutes, moonBath: moonBath === "yes", services: [], depositCents } } : {}),
    };
    const render = () => { stateIndex = 0; return AppointmentDialog(props); };
    let tree = render();
    assert.equal(findElement(tree, (element) => element.props?.id === "appointment-deposit"), null);
    if (changeDeposit !== undefined) {
      const toggle = findElement(tree, (element) => element.type === "button" && element.props?.["aria-expanded"] === false && findElement(element, (child) => child.type === "span" && child.props?.children === "Sinal de agendamento"));
      assert.ok(toggle);
      toggle.props.onClick();
      tree = render();
      const select = findElement(tree, (element) => element.props?.id === "appointment-deposit");
      assert.ok(select);
      select.props.onChange({ target: { value: changeDeposit } });
      tree = render();
      findElement(tree, (element) => element.props?.["aria-controls"] === "appointment-deposit-fields").props.onClick();
      tree = render();
      assert.equal(findElement(tree, (element) => element.props?.id === "appointment-deposit"), null);
    }
    if (!editing) {
      const duration = findElement(tree, (element) => element.props?.id === "appointment-duration");
      assert.ok(duration);
      duration.props.onChange({ target: { value: String(minutes) } });
      tree = render();
    }
    const form = findElement(tree, (element) => element.type === "form");
    assert.ok(form);
    await form.props.onSubmit({ preventDefault() {}, currentTarget: {} });
    return { confirmations, requests, saved, savedIds, savedMessages, simulated };
  } finally {
    Object.assign(globalThis, original);
  }
}

test("agendamento simulado preserva máquina e duração sem chamar a API", async () => {
  const result = await submit({ minutes: 75, moonBath: "no", editing: false, demoMode: true });
  assert.equal(result.requests.length, 0);
  assert.equal(result.saved.length, 1);
  assert.equal(result.simulated[0].durationMinutes, 75);
  assert.deepEqual(result.simulated[0].services, [{ id: "demo-sunray", name: "Sunray (exemplo)" }]);
  assert.equal(result.simulated[0].time, "08:00");
});

test("menos de 90 minutos com banho de lua exige confirmação antes de salvar", async () => {
  const cancelled = await submit({ minutes: 89, moonBath: "yes", confirmResult: false });
  assert.match(cancelled.confirmations[0], /90 minutos.*89 minutos/);
  assert.equal(cancelled.requests.length, 0);
  assert.equal(cancelled.saved.length, 0);

  const confirmed = await submit({ minutes: 75, moonBath: "yes" });
  assert.equal(confirmed.confirmations.length, 1);
  assert.equal(confirmed.requests[0].method, "PUT");
  assert.equal(confirmed.requests[0].body.durationMinutes, 75);
  assert.equal(confirmed.requests[0].body.moonBath, true);
  assert.equal(confirmed.saved.length, 1);
  assert.deepEqual(confirmed.savedIds, ["appointment-id"]);
  assert.equal(confirmed.savedMessages[0].customerName, "Cliente");

  const created = await submit({ minutes: 60, moonBath: "yes", editing: false });
  assert.equal(created.confirmations.length, 1);
  assert.equal(created.requests[0].method, "POST");
  assert.equal(created.requests[0].body.durationMinutes, 60);
  assert.deepEqual(created.savedIds, ["appointment-id"]);
  assert.equal(created.savedMessages[0].services[0].name, "Serviço");
});

test("sinal fica fechado e o valor é preservado ao salvar ou fechar o seletor", async () => {
  const existing = await submit({ minutes: 60, moonBath: "no", depositCents: 5000 });
  assert.equal(existing.requests[0].body.depositCents, 5000);
  const selected = await submit({ minutes: 60, moonBath: "no", editing: false, changeDeposit: "1000" });
  assert.equal(selected.requests[0].body.depositCents, 1000);
  const cleared = await submit({ minutes: 60, moonBath: "no", depositCents: 5000, changeDeposit: "" });
  assert.equal(cleared.requests[0].body.depositCents, null);
});

test("dia da semana acompanha a data escolhida", () => {
  states = [];
  const props = { date: "2026-12-05", time: "08:00", onClose() {}, onBlockSaved() {}, onSaved() {} };
  const render = () => { stateIndex = 0; return AppointmentDialog(props); };
  let tree = render();
  assert.equal(findElement(tree, (element) => element.props?.id === "appointment-weekday").props.children, "sábado");

  for (const [date, weekday] of [["2026-12-07", "segunda-feira"], ["2024-02-29", "quinta-feira"], ["", ""]]) {
    findElement(tree, (element) => element.props?.id === "appointment-date").props.onChange({ target: { value: date } });
    tree = render();
    assert.equal(findElement(tree, (element) => element.props?.id === "appointment-weekday").props.children, weekday);
  }
});

test("90 minutos ou mais e opções sem banho de lua não exibem alerta", async () => {
  for (const [minutes, moonBath] of [[90, "yes"], [91, "yes"], [30, "no"], [30, "unspecified"], [30, null]]) {
    const result = await submit({ minutes, moonBath });
    assert.equal(result.confirmations.length, 0);
    assert.equal(result.requests.length, 1);
  }
});
