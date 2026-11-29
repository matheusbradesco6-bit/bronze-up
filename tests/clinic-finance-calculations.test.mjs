import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const sourcePath = path.join(path.dirname(fileURLToPath(import.meta.url)), "../src/lib/clinic-finance-calculations.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const finance = { exports: {} };
const holidaysSource = fs.readFileSync(path.join(path.dirname(sourcePath), "brazilian-holidays.ts"), "utf8");
const holidaysCompiled = ts.transpileModule(holidaysSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const holidays = { exports: {} };
new Function("module", "exports", holidaysCompiled)(holidays, holidays.exports);
new Function("require", "module", "exports", compiled)((name) => {
  if (name === "./brazilian-holidays") return holidays.exports;
  throw new Error(`Dependência inesperada: ${name}`);
}, finance, finance.exports);

test("parses Brazilian money values and rounds cents", () => {
  assert.equal(finance.exports.parseBRL("1.234,56"), 1234.56);
  assert.equal(finance.exports.parseBRL("59.9"), 59.9);
  assert.equal(finance.exports.parseBRL("-10,00"), 0);
  assert.equal(finance.exports.brlInputToCents("1.234,56"), 123456);
  assert.equal(finance.exports.brlInputToCents("0,105"), 11);
});

test("selects only the price in effect on the sale date", () => {
  const versions = [
    { id: 1, catalog_id: 7, amount: 100, valid_from: "2026-01-01" },
    { id: 2, catalog_id: 7, amount: 125, valid_from: "2026-03-01" },
    { id: 3, catalog_id: 8, amount: 80, valid_from: "2026-01-01" },
  ];

  assert.equal(finance.exports.getClinicPriceForDate(versions, 7, "2026-02-28").id, 1);
  assert.equal(finance.exports.getClinicPriceForDate(versions, 7, "2026-03-01").id, 2);
  assert.equal(finance.exports.getClinicPriceForDate(versions, 7, "2025-12-31"), null);
});

test("calculates net values and excludes canceled or missed transactions", () => {
  const rows = [
    { type: "Receita", value: "100,00", discount: "10,00", juros: "2,00" },
    { type: "Despesa", value: "40,00", discount: "5,00" },
    { type: "Receita", value: "500,00", transactionStatus: "canceled" },
    { type: "Despesa", value: "50,00", transactionStatus: "missed" },
  ];

  assert.equal(finance.exports.clinicNetAmount(rows[0]), 92);
  assert.deepEqual(finance.exports.summarizeClinicTransactions(rows), {
    revenue: 92,
    expenses: 35,
    revenueCount: 1,
    averageTicket: 92,
  });
});

test("calculates average ticket as revenue total divided by valid revenue entries", () => {
  const summary = finance.exports.summarizeClinicTransactions([
    { type: "Receita", value: "100,00" },
    { type: "Receita", value: "50,00" },
    { type: "Receita", value: "300,00", transactionStatus: "canceled" },
    { type: "Receita", value: "" },
    { type: "Despesa", value: "25,00" },
  ]);

  assert.equal(summary.revenue, 150);
  assert.equal(summary.revenueCount, 2);
  assert.equal(summary.averageTicket, 75);
});

test("calculates protocol product unit cost and contribution without double-counting fees", () => {
  assert.equal(finance.exports.calculateUnitProductCost(150, 500), 0.3);
  const result = finance.exports.calculateProtocolProfitability({
    salePrice: 100,
    discount: 10,
    quantity: 2,
    durationMinutes: 20,
    products: [{ name: "Ativador", unitCost: 150 / 500, quantity: 5, unitMeasure: "ml" }],
    energyCost: 1.25,
    disposablesCost: 0.75,
    variableLaborCost: 2,
    paymentFeePercent: 3,
    variableTaxPercent: 5,
    otherVariableCost: 0.5,
  });

  assert.equal(150 / 500, 0.3);
  assert.equal(result.revenue, 190);
  assert.equal(result.productCosts, 3);
  assert.equal(result.energyCost, 2.5);
  assert.equal(result.disposablesCost, 1.5);
  assert.equal(result.variableLaborCost, 4);
  assert.equal(result.paymentFee, 5.7);
  assert.equal(result.variableTax, 9.5);
  assert.equal(result.otherVariableCost, 1);
  assert.equal(result.variableCosts, 27.2);
  assert.equal(result.contribution, 162.8);
  assert.ok(Math.abs(result.contributionMarginPercent - 162.8 / 190 * 100) < 0.000001);
  assert.equal(result.contributionPerMinute, 4.07);
  assert.equal(result.products[0].unitCost, 0.3);
  assert.equal(result.products[0].totalCost, 3);
});

test("calculates machine energy consumption and cost per hour and session", () => {
  const energy = finance.exports.calculateMachineEnergy(3000, 1.2, 20);
  assert.equal(energy.kwhPerHour, 3);
  assert.equal(energy.costPerHour, 3.6);
  assert.equal(energy.sessionCost, 1.2);

  const roundedEnergy = finance.exports.calculateMachineEnergy(450, 1.1, 30);
  assert.equal(roundedEnergy.kwhPerHour, 0.45);
  assert.equal(roundedEnergy.costPerHour, 0.5);
  assert.equal(roundedEnergy.sessionCost, 0.25);
});

test("rejects invalid machine energy inputs", () => {
  assert.throws(() => finance.exports.calculateMachineEnergy(0, 1.2, 20));
  assert.throws(() => finance.exports.calculateMachineEnergy(3000, -1, 20));
  assert.throws(() => finance.exports.calculateMachineEnergy(3000, 1.2, 0));
});

test("sums the cost of multiple protocol products per session", () => {
  const result = finance.exports.calculateProtocolProfitability({
    salePrice: 120,
    quantity: 3,
    durationMinutes: 25,
    products: [
      { name: "Ativador", unitCost: 0.3, quantity: 5, unitMeasure: "ml" },
      { name: "Esfoliante", unitCost: 0.12, quantity: 10, unitMeasure: "g" },
      { name: "Touca", unitCost: 2, quantity: 1, unitMeasure: "unidade" },
    ],
  });

  assert.equal(result.productCosts, 14.1);
  assert.equal(result.variableCosts, 14.1);
  assert.equal(result.contribution, 345.9);
  assert.deepEqual(result.products.map((product) => product.sessionCost), [1.5, 1.2, 2]);
});

test("calculates the price required to reach a target protocol contribution margin", () => {
  assert.equal(finance.exports.calculateRequiredProtocolPrice({
    desiredMarginPercent: 40,
    discountPercent: 10,
    fixedVariableCost: 20,
    paymentFeePercent: 3,
    variableTaxPercent: 5,
  }), 42.74);
  assert.equal(finance.exports.calculateRequiredProtocolPrice({
    desiredMarginPercent: 90,
    paymentFeePercent: 10,
    fixedVariableCost: 10,
  }), null);
});

test("rejects invalid protocol profitability inputs", () => {
  assert.throws(() => finance.exports.calculateProtocolProfitability({
    salePrice: 20,
    discount: 21,
    durationMinutes: 10,
    products: [],
  }));
  assert.throws(() => finance.exports.calculateProtocolProfitability({
    salePrice: 20,
    durationMinutes: 0,
    products: [],
  }));
  assert.throws(() => finance.exports.calculateUnitProductCost(150, 0));
});

test("labels Fiorini protocols consistently and keeps Sunray products unchanged", () => {
  const rows = [
    { type: "Receita", value: "100,00", description: "UP BASIC", category: "Atendimentos", financeCatalogId: 1, machineCode: "vertical_fiorini" },
    { type: "Receita", value: "150,00", description: "UP BASIC", category: "Atendimentos", financeCatalogId: 1, machineCode: "horizontal_sunray" },
    { type: "Receita", value: "50,00", description: "UP BASIC FIORINI", category: "Atendimentos" },
  ];

  assert.deepEqual(finance.exports.summarizeClinicRevenueByService(rows, [{ id: 1, name: "UP BASIC" }]), [
    { label: "UP BASIC FIORINI", amount: 150, count: 2 },
    { label: "UP BASIC SUNRAY", amount: 150, count: 1 },
  ]);
});

test("groups Banho de Lua and Banho de Lua 2 as the same product", () => {
  const rows = [
    { type: "Receita", value: "59,90", description: "Banho de Lua", category: "Atendimentos" },
    { type: "Receita", value: "69,90", description: "Banho de Lua 2", category: "Atendimentos" },
  ];

  assert.deepEqual(finance.exports.summarizeClinicRevenueByService(rows, []), [
    { label: "BANHO DE LUA", amount: 129.8, count: 2 },
  ]);
});

test("summarizes weekday, month-week and beginning/end sales averages from complete months", () => {
  const rows = [
    { date: "2026-01-02", type: "Receita", value: "100,00" },
    { date: "2026-01-16", type: "Receita", value: "300,00" },
    { date: "2026-02-03", type: "Receita", value: "100,00" },
    { date: "2026-02-20", type: "Receita", value: "300,00" },
    { date: "2026-03-02", type: "Receita", value: "999,00" },
    { date: "2026-02-10", type: "Despesa", value: "800,00" },
    { date: "2026-02-11", type: "Receita", value: "900,00", transactionStatus: "canceled" },
  ];

  const summary = finance.exports.summarizeClinicSalesTiming(rows, "2026-03-05");
  assert.equal(summary.monthsCount, 2);
  assert.deepEqual(summary.weekdayAverages.map((day) => day.label), ["Terça", "Quarta", "Quinta", "Sexta", "Sábado"]);
  assert.equal(summary.bestWeekday, "Sexta");
  assert.equal(summary.worstWeekday, "Quarta");
  assert.equal(summary.weekdayAverages.find((day) => day.label === "Terça").amount, 100 / 9);
  assert.equal(summary.weekdayAverages.find((day) => day.label === "Sexta").amount, 700 / 9);
  assert.equal(summary.weekAverages[2].amount, 300);
  assert.equal(summary.beginningDailyAverage, 200 / 30);
  assert.equal(summary.endingDailyAverage, 600 / 29);
  assert.equal(summary.monthTrend, "ending");
});

test("summarizes monthly revenue, expenses, balance and change against all previous months", () => {
  const rows = [
    { date: "2026-07-04", month: "2026-07", type: "Receita", value: "1.000,00" },
    { date: "2026-07-05", month: "2026-07", type: "Despesa", value: "400,00" },
    { date: "2026-08-03", month: "2026-08", type: "Receita", value: "1.500,00" },
    { date: "2026-08-04", month: "2026-08", type: "Despesa", value: "500,00" },
    { date: "2026-10-02", month: "2026-10", type: "Receita", value: "1.200,00" },
    { date: "2026-11-02", month: "2026-11", type: "Receita", value: "900,00", transactionStatus: "canceled" },
    { date: "2026-12-02", month: "2026-12", type: "Receita", value: "2.000,00" },
  ];

  const history = finance.exports.summarizeClinicMonthlyHistory(rows, "2026-11-09");
  assert.deepEqual(history.map(({ month }) => month), ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
  assert.deepEqual(
    history.map(({ revenue, expenses, balance }) => ({ revenue, expenses, balance })),
    [
      { revenue: 1000, expenses: 400, balance: 600 },
      { revenue: 1500, expenses: 500, balance: 1000 },
      { revenue: 0, expenses: 0, balance: 0 },
      { revenue: 1200, expenses: 0, balance: 1200 },
      { revenue: 0, expenses: 0, balance: 0 },
    ],
  );
  assert.equal(history[0].revenueChange, null);
  assert.equal(history[1].revenueChange, 50);
  assert.equal(history[1].expensesChange, 25);
  assert.ok(Math.abs(history[1].balanceChange - 400 / 6) < 0.000001);
  assert.equal(history[2].revenueChange, -100);
  assert.equal(history[3].revenueChange, null);
  assert.equal(history[4].revenueChange, -100);
});

test("calculates gerencial DRE only when service costs and expense classifications are complete", () => {
  const rows = [
    { type: "Receita", value: "1.000,00", discount: "100,00", juros: "20,00", category: "Atendimentos", unitCostSnapshot: 100 },
    { type: "Despesa", value: "200,00", category: "Aluguel" },
    { type: "Despesa", value: "50,00", category: "Produtos e materiais" },
    { type: "Despesa", value: "9.999,00", category: "Outros", transactionStatus: "canceled" },
  ];
  const categories = [
    { name: "Aluguel", expenseNature: "fixed" },
    { name: "Produtos e materiais", expenseNature: "variable" },
  ];
  const summary = finance.exports.summarizeClinicDre(rows, categories);

  assert.equal(summary.grossRevenue, 1000);
  assert.equal(summary.deductions, 100);
  assert.equal(summary.otherRevenue, 20);
  assert.equal(summary.netRevenue, 920);
  assert.equal(summary.productCosts, 100);
  assert.equal(summary.fixedExpenses, 200);
  assert.equal(summary.variableExpenses, 50);
  assert.equal(summary.totalExpenses, 250);
  assert.equal(summary.result, 570);
  assert.ok(Math.abs(summary.marginPercent - 570 / 920 * 100) < 0.000001);
  assert.ok(Math.abs(summary.breakEven - 200 / (1 - 150 / 920)) < 0.000001);
  assert.equal(summary.missingCostRows, 0);
  assert.equal(summary.unclassifiedExpenseRows, 0);

  const missingClassification = finance.exports.summarizeClinicDre(rows, [{ name: "Aluguel", expenseNature: "fixed" }]);
  assert.equal(missingClassification.result, null);
  assert.equal(missingClassification.breakEven, null);
  assert.equal(missingClassification.unclassifiedExpenseRows, 1);
  const missingCost = finance.exports.summarizeClinicDre(rows.map((row) => row.type === "Receita" ? { ...row, unitCostSnapshot: null } : row), categories);
  assert.equal(missingCost.result, null);
  assert.equal(missingCost.breakEven, null);
  assert.equal(missingCost.missingCostRows, 1);
});

test("summarizes new and returning clients from agenda names within a filtered period", () => {
  const events = [
    { title: "Ana Silva", start: "2026-01-03T10:00:00-03:00", end: "2026-01-03T11:00:00-03:00" },
    { title: "Ana Silva", start: "2026-01-10T10:00:00-03:00", end: "2026-01-10T11:00:00-03:00" },
    { title: "Bia Souza", start: "2026-01-11T10:00:00-03:00", end: "2026-01-11T11:00:00-03:00" },
    { title: "Cris Lima", start: "2026-01-12T10:00:00-03:00", end: "2026-01-12T11:00:00-03:00", status: "cancelled" },
    { title: "Bia Souza", start: "2026-01-20T10:00:00-03:00", end: "2026-01-20T11:00:00-03:00" },
  ];
  const summary = finance.exports.summarizeClinicClientsInPeriod(
    events,
    "2026-01-10",
    "2026-01-19",
    new Date("2026-01-21T12:00:00-03:00"),
  );
  assert.deepEqual(summary, { identifiedClients: 2, returningClients: 1, newClients: 1, returnRate: 50 });
});

test("identifies new and returning agenda clients by first name, including single-name entries", () => {
  const events = [
    { title: "Ana - UP BASIC", start: "2025-12-10T10:00:00-03:00", end: "2025-12-10T11:00:00-03:00" },
    { title: "Ana Souza - UP NEON", start: "2026-01-05T10:00:00-03:00", end: "2026-01-05T11:00:00-03:00" },
    { title: "Ana Lima - UP GOLD", start: "2026-01-12T10:00:00-03:00", end: "2026-01-12T11:00:00-03:00" },
    { title: "Bia - UP BASIC", start: "2026-01-15T10:00:00-03:00", end: "2026-01-15T11:00:00-03:00" },
    { title: "Duda 123 - UP PHOTON", start: "2026-01-17T10:00:00-03:00", end: "2026-01-17T11:00:00-03:00" },
    { title: "Carla - UP BASIC", start: "2026-01-16T10:00:00-03:00", end: "2026-01-16T11:00:00-03:00", status: "cancelled" },
  ];

  assert.deepEqual(finance.exports.summarizeClinicClientsInPeriod(
    events,
    "2026-01-01",
    "2026-01-31",
    new Date("2026-01-20T12:00:00-03:00"),
  ), {
    identifiedClients: 3,
    returningClients: 1,
    newClients: 2,
    returnRate: 1 / 3 * 100,
  });
});

test("projects annual revenue from realized months and compounds monthly and annual growth rates", () => {
  const history = [
    { month: "2026-01", revenue: 100, expenses: 0, balance: 100, revenueChange: null, expensesChange: null, balanceChange: null },
    { month: "2026-02", revenue: 200, expenses: 0, balance: 200, revenueChange: 100, expensesChange: null, balanceChange: 100 },
  ];
  const projection = finance.exports.projectClinicAnnualRevenue({
    monthlyHistory: history,
    year: 2026,
    today: "2026-03-15",
    currentMonthRevenue: 200,
    currentMonthProjection: 400,
    monthlyGoal: 300,
    monthlyGrowthPercent: 10,
    annualGrowthPercent: 5,
  });

  assert.equal(projection.annualGoal, 3600);
  assert.equal(projection.actualToDate, 500);
  assert.equal(projection.remainingToGoal, 3100);
  assert.ok(Math.abs(projection.progressPercent - 500 / 3600 * 100) < 0.000001);
  assert.equal(projection.months[0].status, "realizado");
  assert.equal(projection.months[2].status, "atual");
  assert.equal(projection.months[2].revenue, 400);
  assert.ok(Math.abs(projection.months[3].revenue - 440) < 0.000001);
  assert.ok(Math.abs(projection.months[4].revenue - 484) < 0.000001);
  const expectedProjection = [100, 200, 400, 440, 484, 532.4, 585.64, 644.204, 708.6244, 779.48684, 857.435524, 943.1790764]
    .reduce((sum, amount) => sum + amount, 0);
  assert.ok(Math.abs(projection.annualProjection - expectedProjection) < 0.000001);
  assert.equal(projection.nextYearGoal, 3780);
  assert.equal(projection.nextYearProjection, projection.annualProjection * 1.05);
});

test("adds FIORINI after supported standalone protocols and uppercases product names", () => {
  const rows = [
    { type: "Receita", value: "100,00", description: "Up Neon", category: "Atendimentos" },
    { type: "Receita", value: "120,00", description: "Up Photon", category: "Atendimentos" },
    { type: "Receita", value: "130,00", description: "Up Glow", category: "Atendimentos" },
    { type: "Receita", value: "140,00", description: "Up Gold", category: "Atendimentos" },
    { type: "Receita", value: "80,00", description: "Lingeries", category: "Produtos" },
    { type: "Receita", value: "60,00", description: "UP BASIC SUNRAY", category: "Atendimentos" },
  ];

  assert.deepEqual(finance.exports.summarizeClinicRevenueByService(rows, []), [
    { label: "UP GOLD FIORINI", amount: 140, count: 1 },
    { label: "UP GLOW FIORINI", amount: 130, count: 1 },
    { label: "UP PHOTON FIORINI", amount: 120, count: 1 },
    { label: "UP NEON FIORINI", amount: 100, count: 1 },
    { label: "LINGERIES", amount: 80, count: 1 },
    { label: "UP BASIC SUNRAY", amount: 60, count: 1 },
  ]);
});

test("counts Tuesday through Saturday while excluding official and agenda holidays", () => {
  const days = finance.exports.clinicBusinessDays(2026, 10);
  assert.ok(days.length > 0);
  assert.ok(days.every((date) => date.getDay() >= 2 && date.getDay() <= 6));
  assert.equal(days.some((date) => finance.exports.clinicLocalDateString(date) === "2026-11-20"), false);
  assert.equal(
    finance.exports.clinicBusinessDays(2026, 10, ["2026-11-03", "invalid"])
      .some((date) => finance.exports.clinicLocalDateString(date) === "2026-11-03"),
    false,
  );
  assert.equal(
    finance.exports.clinicBusinessDays(2026, 3)
      .some((date) => finance.exports.clinicLocalDateString(date) === "2026-04-03"),
    false,
  );
});

test("formats local calendar dates without shifting through UTC", () => {
  assert.equal(finance.exports.clinicLocalDateString(new Date(2026, 0, 2, 0, 15)), "2026-01-02");
});

test("summarizes the agenda as one staff member and counts overlapping time once", () => {
  const events = [
    { title: "Atendimento Fiorini", start: "2026-11-03T12:00:00Z", end: "2026-11-03T13:30:00Z", status: "confirmed" },
    { title: "Atendimento Sunray", start: "2026-11-03T13:00:00Z", end: "2026-11-03T14:00:00Z", status: "confirmed" },
    { title: "Almoço", start: "2026-11-03T15:00:00Z", end: "2026-11-03T16:00:00Z" },
    { title: "Agendamento", start: "2026-11-04T12:00:00Z", end: "2026-11-04T13:00:00Z", status: "confirmed" },
    { title: "Cancelado", start: "2026-11-03T16:00:00Z", end: "2026-11-03T17:00:00Z", status: "cancelled" },
  ];

  assert.deepEqual(finance.exports.summarizeClinicAgenda(events, "2026-11", "2026-11-03"), {
    appointmentCount: 3,
    todayAppointments: events.slice(0, 2),
    bookedMinutes: 120,
    freeMinutesToday: 360,
    occupancyPercentToday: 25,
    conflicts: 1,
    isOperatingDay: true,
  });
  assert.equal(finance.exports.summarizeClinicAgenda(events, "2026-11", "2026-11-01").occupancyPercentToday, null);
});

test("calculates returning clients from full names in past calendar details", () => {
  const events = [
    { title: "Bronze Up - UP NEON", description: "Cliente: Ana Clara Souza\nTelefone: hidden", start: "2025-11-03T12:00:00Z", end: "2025-11-03T13:00:00Z" },
    { title: "Bronze Up - UP GOLD", description: "Cliente: ana clara silva", start: "2026-11-03T12:00:00Z", end: "2026-11-03T13:00:00Z" },
    { title: "Ana Clara (UP NEON)", start: "2026-11-06T12:00:00Z", end: "2026-11-06T13:00:00Z" },
    { title: "Maria de Souza - UP BASIC", start: "2026-11-04T12:00:00Z", end: "2026-11-04T13:00:00Z" },
    { title: "Bronze Up - UP NEON", description: "Cliente: Nome sem sobrenome", start: "2026-11-05T12:00:00Z", end: "2026-11-05T13:00:00Z", status: "cancelled" },
    { title: "Bronze Up - UP BASIC", description: "Serviço sem cliente", start: "2026-11-06T12:00:00Z", end: "2026-11-06T13:00:00Z" },
    { title: "Bronze Up - UP NEON", start: "2026-11-08T12:00:00Z", end: "2026-11-08T13:00:00Z" },
    { title: "Bronze Up - UP NEON", description: "Cliente: Pessoa Futura", start: "2026-11-28T12:00:00Z", end: "2026-11-28T13:00:00Z" },
  ];

  assert.deepEqual(finance.exports.summarizeClientReturns(
    events,
    "2026-11",
    new Date("2026-11-20T12:00:00Z"),
  ), {
    identifiedClients: 2,
    returningClients: 1,
    newClients: 1,
    returnRate: 50,
  });
});

test("lists historical client visits and matches revenue only by unambiguous date and service", () => {
  const events = [
    { id: "basic", title: "Ana Clara - UP BASIC", start: "2026-01-10T12:00:00Z", end: "2026-01-10T13:00:00Z" },
    { id: "moon", title: "Bronze Up - Banho de Lua 2", description: "Cliente: Beatriz Lopes", start: "2026-02-10T12:00:00Z", end: "2026-02-10T13:00:00Z" },
    { id: "ambiguous-a", title: "Carla Dias - UP BASIC", start: "2026-02-11T12:00:00Z", end: "2026-02-11T13:00:00Z" },
    { id: "ambiguous-b", title: "Diana Costa - UP BASIC", start: "2026-02-11T13:00:00Z", end: "2026-02-11T14:00:00Z" },
    { id: "no-service", title: "Eduarda Lima", start: "2026-02-12T12:00:00Z", end: "2026-02-12T13:00:00Z" },
    { id: "canceled", title: "Fernanda Alves - UP BASIC", start: "2026-02-13T12:00:00Z", end: "2026-02-13T13:00:00Z", status: "cancelled" },
    { id: "current", title: "Gabriela Melo - UP BASIC", start: "2026-03-01T12:00:00Z", end: "2026-03-01T13:00:00Z" },
  ];
  const transactions = [
    { date: "2026-01-10", description: "UP BASIC", type: "Receita", value: "100,00", discount: "10,00" },
    { date: "2026-02-10", description: "Banho de Lua 2", type: "Receita", value: "59,90" },
    { date: "2026-02-11", description: "UP BASIC", type: "Receita", value: "70,00" },
    { date: "2026-02-11", description: "UP BASIC", type: "Receita", value: "80,00" },
    { date: "2026-02-13", description: "UP BASIC", type: "Receita", value: "100,00", transactionStatus: "canceled" },
  ];
  const summary = finance.exports.summarizeHistoricalClientVisits(
    events,
    "2026-03",
    new Date("2026-03-01T23:59:59Z"),
    ["UP BASIC", "Banho de Lua 2"],
    transactions,
  );

  assert.equal(summary.visitCount, 5);
  assert.equal(summary.identifiedClients, 5);
  assert.equal(summary.visits.find((visit) => visit.id === "basic").amount, 90);
  assert.equal(summary.visits.find((visit) => visit.id === "moon").amount, 59.9);
  assert.equal(summary.visits.find((visit) => visit.id === "ambiguous-a").amount, null);
  assert.equal(summary.visits.find((visit) => visit.id === "ambiguous-b").amount, null);
  assert.equal(summary.visits.find((visit) => visit.id === "no-service").amount, null);
});
