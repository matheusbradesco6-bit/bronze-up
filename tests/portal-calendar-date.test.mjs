import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/app/portal-agendamentos/calendar-date.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
new Function("module", "exports", code)(loadedModule, loadedModule.exports);
const { shiftCalendarDate } = loadedModule.exports;

test("navega por dias e semanas atravessando mês e ano", () => {
  assert.deepEqual(shiftCalendarDate(new Date(2026, 11, 31), 1, "daily"), new Date(2027, 0, 1));
  assert.deepEqual(shiftCalendarDate(new Date(2027, 0, 1), -1, "daily"), new Date(2026, 11, 31));
  assert.deepEqual(shiftCalendarDate(new Date(2026, 11, 28), 1, "weekly"), new Date(2027, 0, 4));
  assert.deepEqual(shiftCalendarDate(new Date(2027, 0, 4), -1, "weekly"), new Date(2026, 11, 28));
});

test("navega por meses respeitando o último dia e anos bissextos", () => {
  assert.deepEqual(shiftCalendarDate(new Date(2026, 0, 31), 1, "monthly"), new Date(2026, 1, 28));
  assert.deepEqual(shiftCalendarDate(new Date(2024, 2, 31), -1, "monthly"), new Date(2024, 1, 29));
  assert.deepEqual(shiftCalendarDate(new Date(2026, 11, 28), 1, "monthly"), new Date(2027, 0, 28));
});
