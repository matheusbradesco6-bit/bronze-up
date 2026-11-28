export type ClinicPriceVersion = {
  id: number;
  catalog_id: number;
  amount: number;
  valid_from: string;
};

export type ClinicFinancialRow = {
  type: "Receita" | "Despesa";
  value: string | number | null;
  discount?: string | number | null;
  juros?: string | number | null;
  transactionStatus?: "confirmed" | "canceled" | "missed" | null;
};

export type ClinicAgendaEntry = {
  id?: string;
  title: string;
  start: string;
  end: string;
  description?: string;
  status?: string;
};

export function parseBRL(value: string | number | null | undefined): number {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? value : 0;
  if (!value) return 0;
  const normalized = value.includes(",")
    ? value.replace(/\./g, "").replace(",", ".")
    : value;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function brlInputToCents(value: string): number {
  return Math.round(parseBRL(value) * 100);
}

function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day, 12);
}

function clinicPublicHolidays(year: number): Set<string> {
  const holidays = new Set([
    `${year}-01-01`,
    `${year}-01-25`,
    `${year}-04-21`,
    `${year}-05-01`,
    `${year}-07-09`,
    `${year}-09-07`,
    `${year}-10-12`,
    `${year}-11-02`,
    `${year}-11-15`,
    `${year}-11-20`,
    `${year}-12-25`,
  ]);
  const easter = easterSunday(year);
  for (const offset of [-2, 60]) {
    const holiday = new Date(easter);
    holiday.setDate(holiday.getDate() + offset);
    holidays.add(clinicLocalDateString(holiday));
  }
  return holidays;
}

export function clinicBusinessDays(year: number, monthIndex: number, additionalHolidays: string[] = []): Date[] {
  const holidays = clinicPublicHolidays(year);
  for (const holiday of additionalHolidays) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(holiday)) holidays.add(holiday);
  }
  const days = new Date(year, monthIndex + 1, 0).getDate();
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(year, monthIndex, index + 1);
    return date.getDay() >= 2 && date.getDay() <= 6 && !holidays.has(clinicLocalDateString(date)) ? date : null;
  }).filter((date): date is Date => date !== null);
}

export function clinicLocalDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getClinicPriceForDate(
  versions: ClinicPriceVersion[],
  catalogId: number,
  date: string,
): ClinicPriceVersion | null {
  return versions
    .filter((version) => version.catalog_id === catalogId && version.valid_from <= date)
    .sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;
}

export function clinicNetAmount(row: ClinicFinancialRow): number {
  return Math.max(0, parseBRL(row.value) - parseBRL(row.discount) + parseBRL(row.juros));
}

export type ProtocolProfitabilityInput = {
  salePrice: number;
  discount?: number;
  quantity?: number;
  durationMinutes: number;
  products: Array<{ name: string; unitCost: number; quantity: number; unitMeasure: "ml" | "g" | "unidade" }>;
  energyCost?: number;
  disposablesCost?: number;
  variableLaborCost?: number;
  paymentFeePercent?: number;
  variableTaxPercent?: number;
  otherVariableCost?: number;
};

function percentageCents(baseCents: number, percent: number) {
  return Math.round(baseCents * percent / 100);
}

export function calculateUnitProductCost(purchasePrice: number, packageQuantity: number) {
  if (!Number.isFinite(purchasePrice) || purchasePrice < 0
    || !Number.isFinite(packageQuantity) || packageQuantity <= 0) {
    throw new Error("Informe preço de compra válido e quantidade útil maior que zero.");
  }
  return Math.round((purchasePrice / packageQuantity) * 1_000_000) / 1_000_000;
}

export function calculateMachineEnergy(powerWatts: number, pricePerKwh: number, durationMinutes = 60) {
  if (!Number.isFinite(powerWatts) || powerWatts <= 0
    || !Number.isFinite(pricePerKwh) || pricePerKwh < 0
    || !Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error("Informe potência maior que zero, tarifa válida e duração maior que zero.");
  }
  const kwhPerHour = powerWatts / 1000;
  const costPerHourCents = Math.round(kwhPerHour * pricePerKwh * 100);
  const sessionCostCents = Math.round(kwhPerHour * pricePerKwh * durationMinutes / 60 * 100);
  return {
    kwhPerHour,
    costPerHour: costPerHourCents / 100,
    sessionCost: sessionCostCents / 100,
  };
}

export function calculateProtocolProfitability(input: ProtocolProfitabilityInput) {
  const quantity = Math.max(1, Math.floor(input.quantity ?? 1));
  const salePriceCents = Math.round(input.salePrice * 100);
  const discountCents = Math.round((input.discount ?? 0) * 100);
  if (!Number.isFinite(salePriceCents) || salePriceCents < 0
    || !Number.isFinite(discountCents) || discountCents < 0 || discountCents > salePriceCents * quantity
    || !Number.isFinite(input.durationMinutes) || input.durationMinutes <= 0) {
    throw new Error("Informe preço, desconto, quantidade e duração válidos.");
  }
  const revenueCents = Math.max(0, salePriceCents * quantity - discountCents);
  const productCosts = input.products.map((product) => {
    if (!Number.isFinite(product.unitCost) || product.unitCost < 0
      || !Number.isFinite(product.quantity) || product.quantity <= 0) {
      throw new Error(`Quantidade ou custo inválido para ${product.name}.`);
    }
    const unitCost = Math.round(product.unitCost * 1_000_000) / 1_000_000;
    const sessionCostCents = Math.round(unitCost * product.quantity * 100);
    return {
      name: product.name,
      unitMeasure: product.unitMeasure,
      quantityPerSession: product.quantity,
      unitCost,
      sessionCost: sessionCostCents / 100,
      totalCost: sessionCostCents * quantity / 100,
    };
  });
  const productCostsCents = productCosts.reduce((sum, product) => sum + Math.round(product.sessionCost * 100) * quantity, 0);
  const costPerSessionCents = (value: number | undefined, label: string) => {
    const cents = Math.round((value ?? 0) * 100);
    if (!Number.isFinite(cents) || cents < 0) throw new Error(`${label} deve ser igual ou maior que zero.`);
    return cents * quantity;
  };
  const energyCents = costPerSessionCents(input.energyCost, "Energia");
  const disposablesCents = costPerSessionCents(input.disposablesCost, "Descartáveis");
  const laborCents = costPerSessionCents(input.variableLaborCost, "Mão de obra variável");
  const otherCents = costPerSessionCents(input.otherVariableCost, "Outros custos variáveis");
  const paymentFeePercent = input.paymentFeePercent ?? 0;
  const variableTaxPercent = input.variableTaxPercent ?? 0;
  if (![paymentFeePercent, variableTaxPercent].every((value) => Number.isFinite(value) && value >= 0 && value <= 100)) {
    throw new Error("Taxas e tributos variáveis devem estar entre 0% e 100%.");
  }
  const paymentFeeCents = percentageCents(revenueCents, paymentFeePercent);
  const variableTaxCents = percentageCents(revenueCents, variableTaxPercent);
  const variableCostCents = productCostsCents + energyCents + disposablesCents
    + laborCents + paymentFeeCents + variableTaxCents + otherCents;
  const contributionCents = revenueCents - variableCostCents;
  const durationTotalMinutes = input.durationMinutes * quantity;

  return {
    quantity,
    revenue: revenueCents / 100,
    productCosts: productCostsCents / 100,
    energyCost: energyCents / 100,
    disposablesCost: disposablesCents / 100,
    variableLaborCost: laborCents / 100,
    paymentFee: paymentFeeCents / 100,
    variableTax: variableTaxCents / 100,
    otherVariableCost: otherCents / 100,
    variableCosts: variableCostCents / 100,
    contribution: contributionCents / 100,
    contributionMarginPercent: revenueCents > 0 ? contributionCents / revenueCents * 100 : null,
    contributionPerMinute: durationTotalMinutes > 0 ? contributionCents / 100 / durationTotalMinutes : null,
    durationMinutes: input.durationMinutes,
    totalDurationMinutes: durationTotalMinutes,
    products: productCosts,
  };
}

export function calculateRequiredProtocolPrice(input: {
  desiredMarginPercent: number;
  discountPercent?: number;
  fixedVariableCost: number;
  paymentFeePercent?: number;
  variableTaxPercent?: number;
}) {
  const desiredMargin = input.desiredMarginPercent;
  const discount = input.discountPercent ?? 0;
  const fees = (input.paymentFeePercent ?? 0) + (input.variableTaxPercent ?? 0);
  if (![desiredMargin, discount, fees, input.fixedVariableCost].every(Number.isFinite)
    || desiredMargin < 0 || desiredMargin >= 100 || discount < 0 || discount >= 100
    || fees < 0 || fees >= 100 || input.fixedVariableCost < 0) {
    throw new Error("Informe percentuais menores que 100% e custos iguais ou maiores que zero.");
  }
  const denominator = 1 - (desiredMargin + fees) / 100;
  if (denominator <= 0) return null;
  const revenueAfterDiscount = input.fixedVariableCost / denominator;
  const listPrice = revenueAfterDiscount / (1 - discount / 100);
  return Math.round(listPrice * 100) / 100;
}

export type ClinicMonthlyTransactionRow = ClinicFinancialRow & {
  date?: string | null;
  month?: string | null;
};

export type ClinicDreTransactionRow = ClinicFinancialRow & {
  category: string;
  unitCostSnapshot?: number | null;
};

export function summarizeClinicDre(
  rows: ClinicDreTransactionRow[],
  expenseNatures: Array<{ name: string; expenseNature: "fixed" | "variable" | "unknown" }>,
) {
  const activeRows = rows.filter((row) => row.transactionStatus !== "canceled" && row.transactionStatus !== "missed");
  const revenueRows = activeRows.filter((row) => row.type === "Receita" && parseBRL(row.value) > 0);
  const expenseRows = activeRows.filter((row) => row.type === "Despesa" && parseBRL(row.value) > 0);
  const natureByName = new Map(expenseNatures.map((entry) => [entry.name.trim().toLocaleLowerCase("pt-BR"), entry.expenseNature]));
  const grossRevenue = revenueRows.reduce((sum, row) => sum + parseBRL(row.value), 0);
  const deductions = revenueRows.reduce((sum, row) => sum + parseBRL(row.discount), 0);
  const otherRevenue = revenueRows.reduce((sum, row) => sum + parseBRL(row.juros), 0);
  const missingCostRows = revenueRows.filter((row) => row.unitCostSnapshot === null || row.unitCostSnapshot === undefined);
  const productCosts = revenueRows.reduce((sum, row) => sum + (row.unitCostSnapshot ?? 0), 0);
  let fixedExpenses = 0;
  let variableExpenses = 0;
  let unclassifiedExpenseRows = 0;

  for (const row of expenseRows) {
    const nature = natureByName.get(row.category.trim().toLocaleLowerCase("pt-BR")) ?? "unknown";
    if (nature === "fixed") fixedExpenses += clinicNetAmount(row);
    else if (nature === "variable") variableExpenses += clinicNetAmount(row);
    else unclassifiedExpenseRows += 1;
  }

  const totalExpenses = expenseRows.reduce((sum, row) => sum + clinicNetAmount(row), 0);
  const netRevenue = grossRevenue - deductions + otherRevenue;
  const isComplete = revenueRows.length > 0 && missingCostRows.length === 0 && unclassifiedExpenseRows === 0;
  const result = isComplete ? netRevenue - productCosts - totalExpenses : null;
  const variableCostRate = isComplete && netRevenue > 0 ? (productCosts + variableExpenses) / netRevenue : null;
  const breakEven = variableCostRate !== null && variableCostRate < 1
    ? fixedExpenses / (1 - variableCostRate)
    : null;

  return {
    grossRevenue,
    deductions,
    otherRevenue,
    netRevenue,
    productCosts,
    fixedExpenses,
    variableExpenses,
    totalExpenses,
    result,
    marginPercent: result !== null && netRevenue > 0 ? result / netRevenue * 100 : null,
    breakEven,
    missingCostRows: missingCostRows.length,
    unclassifiedExpenseRows,
    revenueRowsCount: revenueRows.length,
    expenseRowsCount: expenseRows.length,
  };
}

export type ClinicMonthlySummary = {
  month: string;
  revenue: number;
  expenses: number;
  balance: number;
  revenueChange: number | null;
  expensesChange: number | null;
  balanceChange: number | null;
};

export function summarizeClinicMonthlyHistory(rows: ClinicMonthlyTransactionRow[], today: string) {
  const amountsByMonth = new Map<string, { revenue: number; expenses: number }>();
  const currentMonth = today.slice(0, 7);
  const validRows = rows.flatMap((row) => {
    if (row.transactionStatus === "canceled" || row.transactionStatus === "missed") return [];
    const date = /^\d{4}-\d{2}-\d{2}$/.test(row.date ?? "")
      ? row.date
      : /^\d{4}-\d{2}$/.test(row.month ?? "")
        ? `${row.month}-01`
        : "";
    const month = (date ?? "").slice(0, 7);
    if (!month || month > currentMonth || clinicNetAmount(row) <= 0) return [];
    return [{ row, month }];
  });

  if (!validRows.length) return [];

  for (const { row, month } of validRows) {
    const summary = amountsByMonth.get(month) ?? { revenue: 0, expenses: 0 };
    if (row.type === "Receita") summary.revenue += clinicNetAmount(row);
    else summary.expenses += clinicNetAmount(row);
    amountsByMonth.set(month, summary);
  }

  const firstMonth = validRows.reduce(
    (earliest, entry) => entry.month < earliest ? entry.month : earliest,
    validRows[0].month,
  );
  const months: ClinicMonthlySummary[] = [];
  let previous: { revenue: number; expenses: number; balance: number } | null = null;
  const cursor = new Date(`${firstMonth}-01T12:00:00`);
  const finalMonth = new Date(`${currentMonth}-01T12:00:00`);

  while (cursor <= finalMonth) {
    const month = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    const summary = amountsByMonth.get(month) ?? { revenue: 0, expenses: 0 };
    const current = {
      revenue: summary.revenue,
      expenses: summary.expenses,
      balance: summary.revenue - summary.expenses,
    };
    const change = (value: number, previousValue: number | undefined) => (
      previousValue !== undefined && previousValue > 0
        ? (value - previousValue) / previousValue * 100
        : null
    );
    months.push({
      month,
      ...current,
      revenueChange: change(current.revenue, previous?.revenue),
      expensesChange: change(current.expenses, previous?.expenses),
      balanceChange: change(current.balance, previous?.balance),
    });
    previous = current;
    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
}

export function projectClinicAnnualRevenue({
  monthlyHistory,
  year,
  today,
  currentMonthRevenue,
  currentMonthProjection,
  monthlyGoal,
  monthlyGoals,
  monthlyGrowthPercent,
  annualGrowthPercent,
}: {
  monthlyHistory: Array<Pick<ClinicMonthlySummary, "month" | "revenue">>;
  year: number;
  today: string;
  currentMonthRevenue: number;
  currentMonthProjection: number;
  monthlyGoal: number;
  monthlyGoals?: number[];
  monthlyGrowthPercent: number;
  annualGrowthPercent: number;
}) {
  const currentMonth = today.slice(0, 7);
  const goalsByMonth = Array.from({ length: 12 }, (_, index) => {
    const goal = monthlyGoals?.[index];
    return typeof goal === "number" && Number.isFinite(goal) && goal >= 0 ? goal : monthlyGoal;
  });
  const annualGoal = goalsByMonth.reduce((sum, goal) => sum + goal, 0);
  const historyByMonth = new Map(
    monthlyHistory
      .filter((entry) => entry.month.startsWith(`${year}-`))
      .map((entry) => [entry.month, entry.revenue]),
  );
  const months: Array<{
    month: string;
    status: "realizado" | "atual" | "projetado";
    revenue: number;
    realizedRevenue: number | null;
    goal: number;
  }> = [];
  let actualToDate = 0;
  let annualProjection = 0;
  let previousProjection = currentMonthProjection;
  const monthlyGrowthMultiplier = 1 + monthlyGrowthPercent / 100;

  for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
    const month = `${year}-${String(monthNumber).padStart(2, "0")}`;
    if (month < currentMonth) {
      const revenue = historyByMonth.get(month) ?? 0;
      actualToDate += revenue;
      annualProjection += revenue;
      months.push({ month, status: "realizado", revenue, realizedRevenue: revenue, goal: goalsByMonth[monthNumber - 1] });
      previousProjection = revenue;
    } else if (month === currentMonth) {
      actualToDate += currentMonthRevenue;
      annualProjection += currentMonthProjection;
      months.push({ month, status: "atual", revenue: currentMonthProjection, realizedRevenue: currentMonthRevenue, goal: goalsByMonth[monthNumber - 1] });
      previousProjection = currentMonthProjection;
    } else {
      const revenue = previousProjection * monthlyGrowthMultiplier;
      annualProjection += revenue;
      months.push({ month, status: "projetado", revenue, realizedRevenue: null, goal: goalsByMonth[monthNumber - 1] });
      previousProjection = revenue;
    }
  }

  const annualGrowthMultiplier = 1 + annualGrowthPercent / 100;
  return {
    year,
    months,
    annualGoal,
    actualToDate,
    remainingToGoal: Math.max(0, annualGoal - actualToDate),
    progressPercent: annualGoal > 0 ? actualToDate / annualGoal * 100 : null,
    annualProjection,
    projectionDifference: annualProjection - annualGoal,
    nextYearGoal: annualGoal * annualGrowthMultiplier,
    nextYearProjection: annualProjection * annualGrowthMultiplier,
  };
}

export type ClinicRevenueCategoryRow = ClinicFinancialRow & {
  description: string;
  category: string;
  financeCatalogId?: number | null;
  machineCode?: string | null;
};

const fioriniProtocolNames = new Set(["UP NEON", "UP PHOTON", "UP GLOW", "UP BASIC", "UP GOLD"]);

export function summarizeClinicRevenueByService(
  rows: ClinicRevenueCategoryRow[],
  catalogItems: Array<{ id: number; name: string }>,
) {
  const catalogNames = new Map(catalogItems.map((item) => [item.id, item.name]));
  const groups = new Map<string, { label: string; amount: number; count: number }>();

  for (const row of rows) {
    if (row.type !== "Receita" || row.transactionStatus === "canceled" || row.transactionStatus === "missed" || parseBRL(row.value) <= 0) continue;

    const rawSourceLabel = (catalogNames.get(row.financeCatalogId ?? -1) ?? row.description).trim();
    const sourceLabel = /^banho\s+de\s+lua\s+2$/iu.test(rawSourceLabel) ? "Banho de Lua" : rawSourceLabel;
    const suffixMatch = sourceLabel.match(/\s+(FIORINI|SUNRAY|HORIZONTAL|VERTICAL)(?:\s+(DEITADA|EM P[EÉ]))?$/iu);
    const machineFromCode = row.machineCode === "horizontal_sunray" ? "Sunray" : null;
    const machineFromSuffix = suffixMatch?.[1].toLocaleUpperCase("pt-BR") === "SUNRAY" ? "Sunray" : null;
    const machine = machineFromCode ?? machineFromSuffix;
    const baseLabel = suffixMatch ? sourceLabel.slice(0, suffixMatch.index).trim() : sourceLabel;
    const normalizedBaseLabel = baseLabel.toLocaleUpperCase("pt-BR");
    const label = (machine
      ? `${baseLabel} ${machine}`
      : fioriniProtocolNames.has(normalizedBaseLabel)
        ? `${baseLabel} FIORINI`
        : baseLabel || row.category).toLocaleUpperCase("pt-BR");
    const key = label.toLocaleUpperCase("pt-BR");
    const group = groups.get(key) ?? { label, amount: 0, count: 0 };
    group.amount += clinicNetAmount(row);
    group.count += 1;
    groups.set(key, group);
  }

  return [...groups.values()].sort((a, b) => b.amount - a.amount);
}

export type ClinicSalesTimingRow = ClinicFinancialRow & {
  date: string;
};

const clinicWeekdayNames = ["Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function summarizeClinicSalesTiming(rows: ClinicSalesTimingRow[], today: string) {
  const revenueByDate = new Map<string, number>();
  const validRows = rows.filter((row) => (
    row.type === "Receita"
    && row.transactionStatus !== "canceled"
    && row.transactionStatus !== "missed"
    && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
    && row.date <= today
    && parseBRL(row.value) > 0
  ));

  for (const row of validRows) {
    revenueByDate.set(row.date, (revenueByDate.get(row.date) ?? 0) + clinicNetAmount(row));
  }

  if (!validRows.length) {
    return {
      hasSalesData: false,
      weekdayAverages: clinicWeekdayNames.map((label) => ({ label, amount: 0, days: 0 })),
      weekAverages: Array.from({ length: 5 }, (_, index) => ({ label: `${index + 1}ª semana`, amount: 0, days: 0 })),
      bestWeekday: null as string | null,
      worstWeekday: null as string | null,
      beginningDailyAverage: null as number | null,
      endingDailyAverage: null as number | null,
      monthTrend: null as "beginning" | "ending" | "balanced" | null,
      monthsCount: 0,
    };
  }

  const firstSale = validRows.reduce((earliest, row) => row.date < earliest ? row.date : earliest, validRows[0].date);
  const firstMonth = `${firstSale.slice(0, 7)}-01`;
  const weekdays = clinicWeekdayNames.map((label) => ({ label, amount: 0, days: 0 }));
  const weekAverages = Array.from({ length: 5 }, (_, index) => ({ label: `${index + 1}ª semana`, amount: 0, days: 0 }));
  const monthParts = [
    { start: 1, end: 15, amount: 0, days: 0 },
    { start: 16, end: 31, amount: 0, days: 0 },
  ];
  let monthsCount = 0;

  const cursor = new Date(`${firstMonth}T12:00:00`);
  const finalDate = new Date(`${today}T12:00:00`);
  while (cursor <= finalDate) {
    const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12);
    const monthLastDay = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0, 12).getDate();
    const monthIsComplete = monthStart.getFullYear() !== finalDate.getFullYear()
      || monthStart.getMonth() !== finalDate.getMonth();
    if (monthIsComplete) monthsCount += 1;

    for (let day = 1; day <= monthLastDay; day += 1) {
      const date = new Date(cursor.getFullYear(), cursor.getMonth(), day, 12);
      if (date > finalDate) break;
      const dateKey = clinicLocalDateString(date);
      const revenue = revenueByDate.get(dateKey) ?? 0;
      const weekdayIndex = date.getDay() - 2;
      if (weekdayIndex >= 0) {
        const weekday = weekdays[weekdayIndex];
        weekday.amount += revenue;
        weekday.days += 1;
      }

      const weekIndex = Math.floor((day - 1) / 7);
      const week = weekAverages[weekIndex];
      const weekEndDay = Math.min((weekIndex + 1) * 7, monthLastDay);
      if (week && (monthIsComplete || finalDate.getDate() >= weekEndDay)) {
        week.amount += revenue;
        week.days += 1;
      }

      if (monthIsComplete) {
        const monthPart = day <= 15 ? monthParts[0] : monthParts[1];
        monthPart.amount += revenue;
        monthPart.days += 1;
      }
    }

    cursor.setMonth(cursor.getMonth() + 1);
  }

  const weekdayAverages = weekdays.map((entry) => ({
    ...entry,
    amount: entry.days > 0 ? entry.amount / entry.days : 0,
  }));
  const weekdaysWithSales = weekdayAverages.filter((entry) => entry.amount > 0);
  const bestWeekday = weekdaysWithSales.reduce(
    (best, entry) => entry.amount > best.amount ? entry : best,
    weekdaysWithSales[0],
  )?.label ?? null;
  const worstWeekday = weekdaysWithSales.length
    ? weekdayAverages.reduce((worst, entry) => entry.amount < worst.amount ? entry : worst).label
    : null;

  return {
    hasSalesData: true,
    weekdayAverages,
    weekAverages: weekAverages.map((entry) => ({
      ...entry,
      amount: entry.days > 0 ? entry.amount / entry.days * 7 : 0,
    })),
    bestWeekday,
    worstWeekday,
    beginningDailyAverage: monthParts[0].days > 0 ? monthParts[0].amount / monthParts[0].days : null,
    endingDailyAverage: monthParts[1].days > 0 ? monthParts[1].amount / monthParts[1].days : null,
    monthTrend: monthParts.some((part) => part.days === 0)
      ? null
      : Math.abs(monthParts[0].amount / monthParts[0].days - monthParts[1].amount / monthParts[1].days) < 0.01
        ? "balanced" as const
        : monthParts[0].amount / monthParts[0].days > monthParts[1].amount / monthParts[1].days
          ? "beginning" as const
          : "ending" as const,
    monthsCount,
  };
}

function dateKeyInTimeZone(value: string, timeZone: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function clockMinutesInTimeZone(value: string, timeZone: string): number | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
}

function isClinicAppointment(event: ClinicAgendaEntry) {
  if (event.status === "cancelled") return false;
  const title = event.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !/\b(?:almoco|folga|bloqueio|indisponivel|intervalo)\b/.test(title);
}

function normalizeAgendaLabel(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function getAgendaCustomerDetails(event: ClinicAgendaEntry, serviceNames: string[] = []) {
  const description = event.description ?? "";
  const labeledCustomer = `${description}\n${event.title}`
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(?:cliente|nome(?:\s+completo)?)\s*[:=-]\s*(.+?)\s*$/i)?.[1])
    .find((name) => Boolean(name));
  const labeledService = description
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(?:servi[cç]o|protocolo|produto)\s*[:=-]\s*(.+?)\s*$/i)?.[1])
    .find((name) => Boolean(name));
  const title = event.title.trim();
  const normalizedTitle = normalizeAgendaLabel(title);
  const staticServiceSuffix = title.match(
    /^(.*?)\s*(?:\(\s*(?:(?:bronze\s+up)\s*[-–—]\s*)?(?:up\s*)?(?:basic|neon|photon|gold|glow|banho\s+de\s+lua|lingeries)\s*\)|(?:\s*[-–—|]\s*)(?:up\s*)?(?:basic|neon|photon|gold|glow|banho\s+de\s+lua|lingeries))\s*$/i,
  );
  const staticServiceName = staticServiceSuffix
    ? title.slice(staticServiceSuffix[1].length).replace(/^[\s(–—|-]+|[\s)]+$/g, "").trim()
    : null;
  const knownService = [...serviceNames]
    .filter(Boolean)
    .sort((a, b) => normalizeAgendaLabel(b).length - normalizeAgendaLabel(a).length)
    .find((service) => normalizedTitle.endsWith(normalizeAgendaLabel(service))
      || normalizeAgendaLabel(labeledService ?? "") === normalizeAgendaLabel(service));
  const matchedService = knownService ?? labeledService ?? staticServiceName;
  const normalizedService = knownService ? normalizeAgendaLabel(knownService) : "";
  const dynamicServicePrefix = knownService && normalizedTitle.endsWith(normalizedService)
    ? normalizedTitle.slice(0, normalizedTitle.length - normalizedService.length).replace(/(?:bronze up|bronze|up)\s*$/i, "").trim()
    : null;
  const titleCustomer = staticServiceSuffix?.[1] ?? (dynamicServicePrefix || null)
    ?? (!/^bronze\s+up\s*[-–—]/i.test(title)
      && !/\b(?:up\s*)?(?:basic|neon|photon|gold|glow|banho\s+de\s+lua|lingeries)\b/i.test(normalizedTitle)
      ? title
      : null);
  const customerSource = labeledCustomer ?? titleCustomer;
  if (!customerSource) return { customerName: null, serviceName: matchedService };

  const cleanedName = customerSource
    .replace(/\s+\|\s+.*$/, "")
    .trim()
    .replace(/\s+/g, " ");
  const normalizedName = normalizeAgendaLabel(cleanedName);
  if (/^(?:bronze up|atendimento|agendamento|banho de lua|sem nome)$/.test(normalizedName)) {
    return { customerName: null, serviceName: matchedService };
  }
  const firstName = cleanedName.split(" ")[0];
  if (!firstName || !/[\p{L}]/u.test(firstName)) {
    return { customerName: null, serviceName: matchedService };
  }

  return { customerName: cleanedName, serviceName: matchedService };
}

function getAgendaCustomerName(event: ClinicAgendaEntry): string | null {
  return getAgendaCustomerDetails(event).customerName;
}

function getAgendaCustomerKey(customerName: string): string {
  return normalizeAgendaLabel(customerName).split(" ")[0] ?? "";
}

export function summarizeClientReturns(
  events: ClinicAgendaEntry[],
  month: string,
  now: Date,
  timeZone = "America/Sao_Paulo",
) {
  const historicalCustomers = new Map<string, Set<string>>();
  const selectedMonthCustomers = new Map<string, Set<string>>();

  for (const event of events) {
    if (!isClinicAppointment(event)) continue;
    const appointmentDate = dateKeyInTimeZone(event.start, timeZone);
    const appointmentEnd = new Date(event.end);
    if (!appointmentDate || !Number.isFinite(appointmentEnd.getTime()) || appointmentEnd > now) continue;

    const customerName = getAgendaCustomerName(event);
    if (!customerName) continue;
    const customerKey = getAgendaCustomerKey(customerName);
    if (!customerKey) continue;
    const appointments = historicalCustomers.get(customerKey) ?? new Set<string>();
    appointments.add(appointmentDate);
    historicalCustomers.set(customerKey, appointments);

    if (appointmentDate.startsWith(`${month}-`)) {
      const monthAppointments = selectedMonthCustomers.get(customerKey) ?? new Set<string>();
      monthAppointments.add(appointmentDate);
      selectedMonthCustomers.set(customerKey, monthAppointments);
    }

  }

  let returningClients = 0;
  for (const [customerKey, monthAppointments] of selectedMonthCustomers) {
    const hasEarlierAppointment = [...(historicalCustomers.get(customerKey) ?? [])].some((date) => date < `${month}-01`);
    if (hasEarlierAppointment || monthAppointments.size > 1) returningClients += 1;
  }

  const identifiedClients = selectedMonthCustomers.size;
  return {
    identifiedClients,
    returningClients,
    newClients: identifiedClients - returningClients,
    returnRate: identifiedClients > 0 ? returningClients / identifiedClients * 100 : null,
  };
}

export function summarizeClinicClientsInPeriod(
  events: ClinicAgendaEntry[],
  start: string,
  end: string,
  now: Date,
  timeZone = "America/Sao_Paulo",
) {
  const allCustomers = new Map<string, Set<string>>();
  const selectedCustomers = new Map<string, Set<string>>();

  for (const event of events) {
    if (!isClinicAppointment(event)) continue;
    const appointmentDate = dateKeyInTimeZone(event.start, timeZone);
    const appointmentEnd = new Date(event.end);
    if (!appointmentDate || !Number.isFinite(appointmentEnd.getTime()) || appointmentEnd > now) continue;

    const customerName = getAgendaCustomerName(event);
    if (!customerName) continue;
    const customerKey = getAgendaCustomerKey(customerName);
    if (!customerKey) continue;
    const dates = allCustomers.get(customerKey) ?? new Set<string>();
    dates.add(appointmentDate);
    allCustomers.set(customerKey, dates);
    if (appointmentDate >= start && appointmentDate <= end) {
      const selectedDates = selectedCustomers.get(customerKey) ?? new Set<string>();
      selectedDates.add(appointmentDate);
      selectedCustomers.set(customerKey, selectedDates);
    }
  }

  let returningClients = 0;
  for (const [customerKey, dates] of selectedCustomers) {
    if ([...(allCustomers.get(customerKey) ?? [])].some((date) => date < start) || dates.size > 1) {
      returningClients += 1;
    }
  }
  const identifiedClients = selectedCustomers.size;
  return {
    identifiedClients,
    returningClients,
    newClients: identifiedClients - returningClients,
    returnRate: identifiedClients > 0 ? returningClients / identifiedClients * 100 : null,
  };
}

export type HistoricalClientTransaction = ClinicFinancialRow & {
  date: string;
  description: string;
};

export function summarizeHistoricalClientVisits(
  events: ClinicAgendaEntry[],
  currentMonth: string,
  now: Date,
  serviceNames: string[],
  transactions: HistoricalClientTransaction[],
  timeZone = "America/Sao_Paulo",
) {
  const visitDrafts = events.flatMap((event, index) => {
    if (!isClinicAppointment(event)) return [];
    const date = dateKeyInTimeZone(event.start, timeZone);
    const end = new Date(event.end);
    if (!date || date >= `${currentMonth}-01` || !Number.isFinite(end.getTime()) || end > now) return [];
    const { customerName, serviceName } = getAgendaCustomerDetails(event, serviceNames);
    if (!customerName) return [];
    const key = normalizeAgendaLabel(customerName);
    return [{ id: event.id ?? `${date}-${key}-${index}`, customerName, customerKey: key, date, serviceName }];
  });

  const transactionGroups = new Map<string, number[]>();
  for (const transaction of transactions) {
    if (transaction.type !== "Receita" || transaction.transactionStatus === "canceled" || transaction.transactionStatus === "missed") continue;
    const date = transaction.date.slice(0, 10);
    const serviceKey = normalizeAgendaLabel(transaction.description);
    if (!date || !serviceKey) continue;
    const key = `${date}:${serviceKey}`;
    const amounts = transactionGroups.get(key) ?? [];
    amounts.push(clinicNetAmount(transaction));
    transactionGroups.set(key, amounts);
  }

  const visitsByServiceDate = new Map<string, typeof visitDrafts>();
  for (const visit of visitDrafts) {
    if (!visit.serviceName) continue;
    const key = `${visit.date}:${normalizeAgendaLabel(visit.serviceName)}`;
    const visits = visitsByServiceDate.get(key) ?? [];
    visits.push(visit);
    visitsByServiceDate.set(key, visits);
  }

  const visits = visitDrafts.map((visit) => {
    if (!visit.serviceName) return { ...visit, amount: null as number | null };
    const key = `${visit.date}:${normalizeAgendaLabel(visit.serviceName)}`;
    const amounts = transactionGroups.get(key) ?? [];
    const matchingVisits = visitsByServiceDate.get(key) ?? [];
    const amount = amounts.length === 1 && matchingVisits.length === 1
      ? amounts[0]
      : amounts.length === matchingVisits.length && amounts.length > 1 && amounts.every((value) => value === amounts[0])
        ? amounts[0]
        : null;
    return { ...visit, amount };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.customerName.localeCompare(b.customerName, "pt-BR"));

  const customers = new Map<string, number>();
  for (const visit of visits) customers.set(visit.customerKey, (customers.get(visit.customerKey) ?? 0) + 1);
  const identifiedClients = customers.size;
  const returningClients = [...customers.values()].filter((count) => count > 1).length;
  return {
    visits,
    identifiedClients,
    returningClients,
    visitCount: visits.length,
    returnRate: identifiedClients > 0 ? returningClients / identifiedClients * 100 : null,
  };
}

export function summarizeClinicAgenda(
  events: ClinicAgendaEntry[],
  month: string,
  today: string,
  timeZone = "America/Sao_Paulo",
) {
  const monthEvents = events.filter((event) => (
    isClinicAppointment(event)
    && dateKeyInTimeZone(event.start, timeZone)?.startsWith(`${month}-`)
  ));
  const todayAppointments = monthEvents
    .filter((event) => dateKeyInTimeZone(event.start, timeZone) === today)
    .sort((a, b) => a.start.localeCompare(b.start));
  const openWindows = [[9 * 60, 12 * 60], [13 * 60, 18 * 60]] as const;
  const isOperatingDay = /^\d{4}-\d{2}-\d{2}$/.test(today)
    && new Date(`${today}T12:00:00`).getDay() >= 2
    && new Date(`${today}T12:00:00`).getDay() <= 6;
  const todayIntervals = todayAppointments.flatMap((event) => {
    if (dateKeyInTimeZone(event.end, timeZone) !== today) return [];
    const start = clockMinutesInTimeZone(event.start, timeZone);
    const end = clockMinutesInTimeZone(event.end, timeZone);
    if (start === null || end === null || end <= start) return [];
    return [{ start, end }];
  });
  const intervals = todayIntervals.flatMap(({ start, end }) => openWindows.flatMap(([windowStart, windowEnd]) => {
    const clippedStart = Math.max(start, windowStart);
    const clippedEnd = Math.min(end, windowEnd);
    return clippedEnd > clippedStart ? [{ start: clippedStart, end: clippedEnd }] : [];
  }));
  const mergedIntervals = intervals
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .reduce<Array<{ start: number; end: number }>>((merged, interval) => {
      const last = merged.at(-1);
      if (!last || interval.start >= last.end) merged.push({ ...interval });
      else last.end = Math.max(last.end, interval.end);
      return merged;
    }, []);
  const bookedMinutes = mergedIntervals.reduce((sum, interval) => sum + interval.end - interval.start, 0);
  let conflicts = 0;
  for (let first = 0; first < todayIntervals.length; first += 1) {
    for (let second = first + 1; second < todayIntervals.length; second += 1) {
      if (openWindows.some(([windowStart, windowEnd]) => (
        Math.max(todayIntervals[first].start, todayIntervals[second].start, windowStart)
        < Math.min(todayIntervals[first].end, todayIntervals[second].end, windowEnd)
      ))) conflicts += 1;
    }
  }
  const freeWindows: Array<{ start: number; end: number }> = [];
  if (isOperatingDay) {
    for (const [windowStart, windowEnd] of openWindows) {
      let cursor = windowStart;
      for (const interval of mergedIntervals.filter((entry) => entry.end > windowStart && entry.start < windowEnd)) {
        const start = Math.max(windowStart, interval.start);
        const end = Math.min(windowEnd, interval.end);
        if (start > cursor) freeWindows.push({ start: cursor, end: start });
        cursor = Math.max(cursor, end);
      }
      if (cursor < windowEnd) freeWindows.push({ start: cursor, end: windowEnd });
    }
  }
  const freeToday = freeWindows.reduce((sum, interval) => sum + interval.end - interval.start, 0);
  return {
    appointmentCount: monthEvents.length,
    todayAppointments,
    bookedMinutes,
    freeMinutesToday: freeToday,
    occupancyPercentToday: isOperatingDay ? Math.min(100, bookedMinutes / 480 * 100) : null,
    conflicts,
    isOperatingDay,
  };
}

export function summarizeClinicTransactions(rows: ClinicFinancialRow[]) {
  const summary = rows.reduce((current, row) => {
    if (row.transactionStatus === "canceled" || row.transactionStatus === "missed") return current;
    const amount = clinicNetAmount(row);
    if (row.type === "Receita") {
      current.revenue += amount;
      if (parseBRL(row.value) > 0) current.revenueCount += 1;
    } else {
      current.expenses += amount;
    }
    return current;
  }, { revenue: 0, expenses: 0, revenueCount: 0 });

  return {
    ...summary,
    averageTicket: summary.revenueCount > 0 ? summary.revenue / summary.revenueCount : null,
  };
}
