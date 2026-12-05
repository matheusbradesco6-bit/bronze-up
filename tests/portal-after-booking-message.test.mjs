import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/automatic-message.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
new Function("module", "exports", code)(loaded, loaded.exports);
const { formatAfterBookingMessage, formatAutomaticMessage } = loaded.exports;
const appointment = {
  customerName: "Ana", companionName: "Bia", date: "2026-12-05", time: "09:15",
  services: [{ name: "Sunray" }, { name: "Banho de lua" }],
};

test("preenche todos os marcadores e preserva o texto e as quebras de linha", () => {
  const template = "Olá, {nome}!\nDia {data} às {horario}.\n{protocolo}\nAté logo, {nome}!";
  assert.equal(formatAfterBookingMessage(template, appointment), "Olá, Ana e Bia!\nDia 05/12/2026 às 09:15.\nSunray, Banho de lua\nAté logo, Ana e Bia!");
  assert.match(formatAfterBookingMessage(template, { ...appointment, companionName: null }), /^Olá, Ana!/);
});

test("não copia mensagem com modelo incompleto, marcador desconhecido ou dados inválidos", () => {
  const template = "{nome} {data} {horario} {protocolo}";
  assert.throws(() => formatAfterBookingMessage("", appointment), /Cadastre/);
  assert.throws(() => formatAfterBookingMessage("{nome}", appointment), /{data}.*{horario}.*{protocolo}/);
  assert.throws(() => formatAfterBookingMessage(`${template} {hora}`, appointment), /{hora}/);
  assert.throws(() => formatAfterBookingMessage(template, { ...appointment, services: [] }), /dados do agendamento/);
});

test("não substitui marcadores encontrados nos dados da cliente", () => {
  assert.equal(formatAfterBookingMessage("{nome} {data} {horario} {protocolo}", {
    ...appointment, customerName: "Ana {data}", companionName: null,
  }), "Ana {data} 05/12/2026 09:15 Sunray, Banho de lua");
});

test("confirmação e pós-bronze inserem o nome em modelos universais", () => {
  assert.equal(formatAutomaticMessage("Oi, {nome}! Dia {data} às {horario}.", appointment, "confirmation"), "Oi, Ana e Bia! Dia 05/12/2026 às 09:15.");
  assert.equal(formatAutomaticMessage("Obrigada pela visita, {nome}!", appointment, "after_tan"), "Obrigada pela visita, Ana e Bia!");
  assert.throws(() => formatAutomaticMessage("Obrigada pela visita!", appointment, "after_tan"), /Inclua o marcador \{nome\}/);
  assert.throws(() => formatAutomaticMessage("", appointment, "confirmation"), /Cadastre e salve/);
  assert.throws(() => formatAutomaticMessage("Oi {nome}, {cliente}", appointment, "after_tan"), /{cliente}/);
});
