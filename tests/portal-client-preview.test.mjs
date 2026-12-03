import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/client-list.tsx", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const loadedModule = { exports: {} };
const jsx = (type, props) => ({ type, props });
const effects = [];
const localRequire = (name) => {
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
  if (name === "react") return {
    useState: (initial) => [initial, () => {}],
    useCallback: (callback) => callback,
    useEffect: (effect) => effects.push(effect),
  };
  if (name === "./client-csv") return { downloadClientCsv() {} };
  if (name === "./client-profile") return { __esModule: true, default: () => null };
  throw new Error(`Importação inesperada: ${name}`);
};
new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);

function elements(element, predicate) {
  if (!element || typeof element !== "object") return [];
  if (Array.isArray(element)) return element.flatMap((child) => elements(child, predicate));
  return [...(predicate(element) ? [element] : []), ...elements(element.props?.children, predicate)];
}

test("listagem simulada exibe cliente sem consultar API ou oferecer alterações reais", () => {
  effects.length = 0;
  const tree = loadedModule.exports.default({ demoClients: [{ id: "teste", code: "Simulado", name: "Cliente de teste", phone: "", email: "", birthDate: null, notes: "" }] });
  assert.equal(elements(tree, (element) => element.type === "td" && element.props.children === "Cliente de teste").length, 1);
  assert.equal(elements(tree, (element) => element.type === "button" && element.props.children === "Editar").length, 0);
  assert.equal(elements(tree, (element) => element.type === "button" && element.props.children === "Ver ficha da cliente").length, 1);
  for (const effect of effects) assert.equal(effect(), undefined);
});

test("ficha simulada reúne atendimentos pelo telefone e inclui a segunda cliente", () => {
  const helperSource = readFileSync(new URL("../src/app/portal-agendamentos/portal-client.ts", import.meta.url), "utf8");
  const helperCode = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const helperModule = { exports: {} };
  new Function("require", "module", "exports", helperCode)(localRequire, helperModule, helperModule.exports);
  const appointment = {
    id: "1", customerName: "Cliente", phone: "(11) 99999-9999", email: "", birthDate: null,
    notes: "Primeira observação", date: "2030-01-03", time: "09:00", durationMinutes: 75,
    moonBath: false, depositCents: null, services: [{ id: "sunray", name: "Sunray" }],
    companion: { name: "Amiga", phone: "11988888888", email: "", birthDate: null },
  };
  const profiles = helperModule.exports.simulatedClientProfiles([
    appointment,
    { ...appointment, id: "2", phone: "11999999999", companion: null, notes: "Segunda observação" },
  ]);
  assert.equal(profiles.length, 2);
  assert.deepEqual(profiles[0].appointments.map((entry) => entry.notes), ["Primeira observação", "Segunda observação"]);
  assert.equal(profiles[1].appointments[0].otherParticipant, "Cliente");
  const withoutPhone = { ...appointment, phone: "", companion: null };
  const sameClient = { ...withoutPhone, id: "3", simulatedClientId: "1-0" };
  assert.equal(helperModule.exports.simulatedClientProfiles([withoutPhone, sameClient])[0].appointments.length, 2);
  assert.equal(helperModule.exports.matchesClientSearch(profiles[0].client, "clie"), true);
  assert.equal(helperModule.exports.matchesClientSearch(profiles[0].client, "lien"), false);
  assert.equal(helperModule.exports.matchesClientSearch(profiles[0].client, "99999"), true);
  const withSkin = helperModule.exports.simulatedClientProfiles([
    { ...appointment, skinType: "branca" },
    { ...appointment, id: "4", skinType: "parda" },
    { ...appointment, id: "5", skinType: null },
  ]);
  assert.equal(withSkin[0].client.skinType, "parda");
  assert.equal(withSkin[1].client.skinType, null);
});

test("último atendimento exclui futuros e em andamento no horário de São Paulo", () => {
  const source = readFileSync(new URL("../src/app/portal-agendamentos/portal-client.ts", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const helperModule = { exports: {} };
  new Function("require", "module", "exports", code)(localRequire, helperModule, helperModule.exports);
  const item = (id, date, time, durationMinutes, moonBath) => ({ id, date, time, durationMinutes, moonBath, services: [{ id: "s", name: "Sunray" }] });
  const now = new Date("2026-12-03T15:00:00Z");
  const appointments = [item("futuro", "2026-12-04", "09:00", 75, false), item("em andamento", "2026-12-03", "11:30", 75, true), item("concluído", "2026-12-03", "10:30", 90, false)];
  assert.equal(helperModule.exports.lastCompletedAppointment(appointments, now).id, "concluído");
  assert.equal(helperModule.exports.lastCompletedAppointment(appointments.slice(0, 2), now), null);
  assert.throws(() => helperModule.exports.lastCompletedAppointment([item("inválido", "2026-02-30", "09:00", 75, false)], now), /inválido/);
});
