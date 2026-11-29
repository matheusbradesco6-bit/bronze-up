import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/lib/brazilian-holidays.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const loadedModule = { exports: {} };
new Function("module", "exports", code)(loadedModule, loadedModule.exports);
const { nationalHolidaysForMonth } = loadedModule.exports;

test("lista apenas os dez feriados nacionais oficiais de 2026 no mês correspondente", () => {
  const all = Array.from({ length: 12 }, (_, month) => nationalHolidaysForMonth(2026, month).map(({ day, name }) => [month + 1, day, name])).flat();
  assert.deepEqual(all, [
    [1, 1, "Confraternização Universal"], [4, 3, "Paixão de Cristo"], [4, 21, "Tiradentes"],
    [5, 1, "Dia do Trabalho"], [9, 7, "Independência do Brasil"], [10, 12, "Nossa Senhora Aparecida"],
    [11, 2, "Finados"], [11, 15, "Proclamação da República"], [11, 20, "Consciência Negra"], [12, 25, "Natal"],
  ]);
  assert.deepEqual(nationalHolidaysForMonth(2026, 1), []);
  assert.deepEqual(nationalHolidaysForMonth(2026, 5), []);
});

test("Paixão de Cristo muda de mês e Consciência Negra é nacional a partir de 2024", () => {
  assert.ok(nationalHolidaysForMonth(2027, 2).some((holiday) => holiday.day === 26 && holiday.name === "Paixão de Cristo"));
  assert.ok(nationalHolidaysForMonth(2025, 3).some((holiday) => holiday.day === 18 && holiday.name === "Paixão de Cristo"));
  assert.ok(!nationalHolidaysForMonth(2023, 10).some((holiday) => holiday.day === 20));
  assert.ok(nationalHolidaysForMonth(2024, 10).some((holiday) => holiday.day === 20));
});
