"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Clock3,
  Download,
  HeartPulse,
  Landmark,
  PieChart,
  ReceiptText,
  RefreshCw,
  Scale,
  Target,
  TrendingDown,
  TrendingUp,
  UsersRound,
  Wallet,
  Waves,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  projectClinicAnnualRevenue,
  summarizeClinicClientsInPeriod,
  summarizeClinicDre,
  summarizeClinicMonthlyHistory,
  summarizeClinicRevenueByService,
} from "@/lib/clinic-finance-calculations";

type Transaction = {
  id: number;
  month: string;
  date: string;
  description: string;
  category: string;
  type: "Receita" | "Despesa";
  value: string;
  discount?: string;
  juros?: string;
  transactionStatus?: "confirmed" | "canceled" | "missed" | null;
  financeCategoryId?: number | null;
  financeCatalogId?: number | null;
  machineCode?: string | null;
  unitCostSnapshot?: number | null;
  paymentStatus?: "pending" | "paid" | "partial" | "overdue" | null;
};

type AgendaEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  description?: string;
  status?: string;
};

type PeriodMode = "day" | "week" | "month" | "year" | "custom";
type GoalSettings = { daily: number; monthly: number; monthlyGoals: number[]; monthlyGrowthPercent: number; annualGrowthPercent: number };
type ChartPoint = { key: string; label: string; revenue: number; expenses: number; balance: number };
type ExpenseNature = "fixed" | "variable" | "unknown";
type FinanceCategory = { id: number; name: string; expenseNature: ExpenseNature };
type MonthlyHistoryPoint = ChartPoint & {
  revenueChange: number | null;
  expensesChange: number | null;
  balanceChange: number | null;
};

const GOALS_STORAGE_KEY = "bronzeup_overview_goals";
const DEFAULT_GOALS: GoalSettings = {
  daily: 1000,
  monthly: 20000,
  monthlyGoals: Array(12).fill(20000),
  monthlyGrowthPercent: 0,
  annualGrowthPercent: 0,
};
const TIME_ZONE = "America/Sao_Paulo";
const cardColors = {
  green: "border-[#d2e7d2] bg-[#f3faf1] text-[#258342]",
  red: "border-[#f2d8d1] bg-[#fff5f2] text-[#c44737]",
  gold: "border-[#ecd8b9] bg-[#fffaf2] text-[#bd852f]",
  brown: "border-[#e8d9c9] bg-white text-[#493426]",
  muted: "border-[#eadfce] bg-[#faf7f2] text-[#927d67]",
};

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function addDays(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function daysBetweenInclusive(start: string, end: string) {
  return Math.max(1, Math.round((parseLocalDate(end).getTime() - parseLocalDate(start).getTime()) / 86_400_000) + 1);
}

function amountValue(value: string | number | null | undefined) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const normalized = String(value ?? "").trim().replace(/[^\d,.-]/g, "");
  const brazilian = normalized.includes(",")
    ? normalized.replace(/\./g, "").replace(",", ".")
    : normalized;
  const parsed = Number.parseFloat(brazilian);
  return Number.isFinite(parsed) ? parsed : 0;
}

function netAmount(row: Transaction) {
  return Math.max(0, amountValue(row.value) - amountValue(row.discount) + amountValue(row.juros));
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

function formatDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "—";
  return parseLocalDate(value).toLocaleDateString("pt-BR");
}

function eventDateKey(value: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function eventClockMinutes(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  return hour * 60 + minute;
}

function isAppointmentEvent(event: AgendaEvent) {
  const title = event.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return !/\b(?:almoco|folga|bloqueio|indisponivel|intervalo)\b/.test(title);
}

function clockLabel(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function transactionDate(row: Transaction) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return row.date;
  return /^\d{4}-\d{2}$/.test(row.month) ? `${row.month}-01` : "";
}

function rowAmount(row: Transaction) {
  return netAmount(row);
}

function dateRangeChartPoints(rows: Transaction[], start: string, end: string, granularity: "month" | "year") {
  const grouped = new Map<string, ChartPoint>();
  const firstYear = Number(start.slice(0, 4));
  const lastYear = Number(end.slice(0, 4));
  let cursor = granularity === "year"
    ? new Date(firstYear, 0, 1, 12)
    : new Date(firstYear, Number(start.slice(5, 7)) - 1, 1, 12);
  const last = granularity === "year"
    ? new Date(lastYear, 0, 1, 12)
    : new Date(lastYear, Number(end.slice(5, 7)) - 1, 1, 12);
  while (cursor <= last) {
    const key = granularity === "year"
      ? String(cursor.getFullYear())
      : `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    grouped.set(key, {
      key,
      label: granularity === "year"
        ? key
        : cursor.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", ""),
      revenue: 0,
      expenses: 0,
      balance: 0,
    });
    cursor = granularity === "year"
      ? new Date(cursor.getFullYear() + 1, 0, 1, 12)
      : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12);
  }
  for (const row of rows) {
    const date = transactionDate(row);
    if (!date || date < start || date > end) continue;
    const key = granularity === "year" ? date.slice(0, 4) : date.slice(0, 7);
    const point = grouped.get(key);
    if (!point) continue;
    if (row.type === "Receita") point.revenue += rowAmount(row);
    else point.expenses += rowAmount(row);
    point.balance = point.revenue - point.expenses;
  }
  return [...grouped.values()];
}

function percentageChange(current: number, previous: number) {
  return previous > 0 ? (current - previous) / previous * 100 : null;
}

function DonutChart({ groups, total, label }: {
  groups: Array<{ label: string; amount: number }>;
  total: number;
  label: string;
}) {
  const colors = ["#d94691", "#f0ac32", "#7956aa", "#f39b29", "#87521d", "#8d9c67", "#c87853", "#c5a988"];
  const circumference = 2 * Math.PI * 42;
  let accumulated = 0;
  return (
    <div className="relative mx-auto aspect-square w-36 max-w-full">
      <svg viewBox="0 0 100 100" role="img" aria-label={`${label} por categoria`} className="size-full -rotate-90">
        <circle cx="50" cy="50" r="42" fill="none" stroke="#f1e8dc" strokeWidth="12" />
        {groups.map((group, index) => {
          const length = total > 0 ? group.amount / total * circumference : 0;
          const dashOffset = -accumulated;
          accumulated += length;
          return <circle key={group.label} cx="50" cy="50" r="42" fill="none" stroke={colors[index % colors.length]} strokeWidth="12" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} />;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <strong className="text-sm text-[#493426]">{formatCurrency(total)}</strong>
        <span className="text-[10px] text-[#927d67]">Total</span>
      </div>
    </div>
  );
}

function ExecutiveChart({ points }: { points: ChartPoint[] }) {
  const width = 720;
  const height = 250;
  const padding = { top: 16, right: 20, bottom: 34, left: 90 };
  const values = points.flatMap((point) => [point.revenue, point.expenses, point.balance]);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const plotWidth = width - padding.left - padding.right;
  const slotWidth = Math.min(34, plotWidth / Math.max(points.length, 1) * 0.3);
  const groupPadding = slotWidth + 2;
  const x = (index: number) => points.length === 1
    ? padding.left + plotWidth / 2
    : padding.left + groupPadding + index * (plotWidth - groupPadding * 2) / (points.length - 1);
  const y = (value: number) => padding.top + (max - value) * (height - padding.top - padding.bottom) / span;
  const labelIndexes = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Receitas, despesas e resultado por mês" className="min-w-[600px]">
        {[0, 1, 2, 3].map((line) => {
          const value = max * (1 - line / 3);
          const lineY = y(value);
          const tickLabel = new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL",
            notation: "compact",
            maximumFractionDigits: 1,
          }).format(value);
          return <g key={line}><line x1={padding.left} x2={width - padding.right} y1={lineY} y2={lineY} stroke="#efe6da" strokeDasharray="4 5" /><text x={padding.left - 8} y={lineY + 4} textAnchor="end" fill="#765f48" fontSize="11">{tickLabel}</text></g>;
        })}
        {points.map((point, index) => {
          const base = y(0);
          return (
            <g key={point.key}>
              <rect x={x(index) - slotWidth - 2} y={Math.min(y(point.revenue), base)} width={slotWidth} height={Math.max(1, Math.abs(base - y(point.revenue)))} rx="2" fill="#40a264"><title>{`${point.label} — receitas: ${formatCurrency(point.revenue)}`}</title></rect>
              <rect x={x(index) + 2} y={Math.min(y(point.expenses), base)} width={slotWidth} height={Math.max(1, Math.abs(base - y(point.expenses)))} rx="2" fill="#e78383"><title>{`${point.label} — despesas: ${formatCurrency(point.expenses)}`}</title></rect>
              <circle cx={x(index)} cy={y(point.balance)} r="3.5" fill="#c99746"><title>{`${point.label} — saldo: ${formatCurrency(point.balance)}`}</title></circle>
              {labelIndexes.has(index) && <text x={x(index)} y={height - 10} textAnchor="middle" fill="#806b56" fontSize="10">{point.label}</text>}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-4 text-[11px] font-semibold text-[#6f5b42]">
        <span><i className="mr-1 inline-block size-2 rounded-full bg-[#40a264]" />Receitas</span>
        <span><i className="mr-1 inline-block size-2 rounded-full bg-[#e78383]" />Despesas</span>
        <span><i className="mr-1 inline-block size-2 rounded-full bg-[#c99746]" />Saldo</span>
      </div>
    </div>
  );
}

function CashflowChart({ groups }: { groups: Array<{ label: string; revenue: number; expenses: number }> }) {
  const max = Math.max(...groups.flatMap((group) => [group.revenue, group.expenses]), 1);
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.label}>
          <div className="mb-1 flex justify-between text-[11px] font-semibold text-[#765f48]"><span>{group.label}</span><span>Entradas {formatCurrency(group.revenue)} · Saídas {formatCurrency(group.expenses)}</span></div>
          <div className="grid gap-1">
            <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#40a264]" style={{ width: `${group.revenue / max * 100}%` }} /></div>
            <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#e78383]" style={{ width: `${group.expenses / max * 100}%` }} /></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DreWaterfall({ summary }: { summary: ReturnType<typeof summarizeClinicDre> }) {
  if (summary.result === null) {
    const pending = [
      summary.missingCostRows > 0 ? `${summary.missingCostRows} lançamento(s) de receita sem custo cadastrado` : null,
      summary.unclassifiedExpenseRows > 0 ? `${summary.unclassifiedExpenseRows} despesa(s) sem classificação fixa/variável` : null,
      summary.revenueRowsCount === 0 ? "sem receita no período" : null,
    ].filter(Boolean);
    return (
      <div className="rounded-xl border border-[#eadfce] bg-[#faf7f2] p-4">
        <p className="text-sm font-bold text-[#493426]">Resultado: Não calculado</p>
        <p className="mt-1 text-xs leading-5 text-[#806b56]">Para calcular o resultado corretamente, cadastre os custos unitários e classifique as despesas como fixas ou variáveis.</p>
        {pending.length > 0 && <ul className="mt-2 list-inside list-disc text-[11px] text-[#927d67]">{pending.map((item) => <li key={item}>{item}</li>)}</ul>}
      </div>
    );
  }

  const stages = [
    { label: "Receita bruta", amount: summary.grossRevenue, kind: "total" as const },
    { label: "Deduções", amount: -summary.deductions, kind: "change" as const },
    { label: "Custos de produtos/serviços", amount: -summary.productCosts, kind: "change" as const },
    { label: "Despesas operacionais", amount: -summary.totalExpenses, kind: "change" as const },
    { label: "Resultado gerencial", amount: summary.result, kind: "total" as const },
  ];
  const cumulative = stages.map((stage, index) => {
    if (stage.kind === "total") return stage.amount;
    return stages.slice(0, index + 1).reduce((sum, item) => sum + item.amount, 0);
  });
  const max = Math.max(...cumulative, summary.grossRevenue, 1);
  const width = 620;
  const height = 220;
  const top = 18;
  const bottom = 38;
  const base = height - bottom;
  const plotHeight = base - top;
  const y = (value: number) => base - Math.max(0, value) / max * plotHeight;
  const slot = width / stages.length;
  const barWidth = slot * 0.52;
  let previous = 0;
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gráfico de cascata do resultado gerencial" className="min-w-[500px]">
        <line x1="0" x2={width} y1={base} y2={base} stroke="#eadfce" />
        {stages.map((stage, index) => {
          const current = cumulative[index];
          const isTotal = stage.kind === "total";
          const startValue = isTotal ? 0 : Math.min(previous, current);
          const endValue = isTotal ? stage.amount : Math.max(previous, current);
          const barY = y(endValue);
          const barHeight = Math.max(2, y(startValue) - barY);
          const x = index * slot + (slot - barWidth) / 2;
          const fill = isTotal ? (stage.amount >= 0 ? "#389456" : "#c44737") : stage.amount >= 0 ? "#c99746" : "#dd766c";
          const labelLines = stage.label.split(" ");
          previous = current;
          return (
            <g key={stage.label}>
              <rect x={x} y={barY} width={barWidth} height={barHeight} rx="3" fill={fill}>
                <title>{`${stage.label}: ${formatCurrency(stage.amount)}`}</title>
              </rect>
              <text x={x + barWidth / 2} y={Math.max(top + 10, barY - 5)} textAnchor="middle" fill="#493426" fontSize="10" fontWeight="600">{formatCurrency(stage.amount)}</text>
              <text x={x + barWidth / 2} y={base + 13} textAnchor="middle" fill="#806b56" fontSize="9">
                {labelLines.slice(0, 3).map((line, lineIndex) => <tspan key={`${line}-${lineIndex}`} x={x + barWidth / 2} dy={lineIndex === 0 ? 0 : 10}>{line}</tspan>)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function rangeForMode(mode: PeriodMode, today: string, customStart: string, customEnd: string, selectedYear: number) {
  const current = parseLocalDate(today);
  if (mode === "day") return { start: today, end: today };
  if (mode === "week") {
    const weekday = (current.getDay() + 6) % 7;
    return { start: localDateKey(addDays(current, -weekday)), end: today };
  }
  if (mode === "month") {
    return { start: `${today.slice(0, 7)}-01`, end: today };
  }
  if (mode === "year") {
    const year = String(selectedYear);
    return { start: `${year}-01-01`, end: selectedYear === Number(today.slice(0, 4)) ? today : `${year}-12-31` };
  }
  if (!customStart && !customEnd) return { start: today, end: today };
  if (!customStart) return { start: customEnd, end: customEnd };
  if (!customEnd) return { start: customStart, end: customStart };
  return customStart <= customEnd
    ? { start: customStart, end: customEnd }
    : { start: customEnd, end: customStart };
}

function mergeIntervals(intervals: Array<[number, number]>) {
  const merged: Array<[number, number]> = [];
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

function availabilityForDay(events: AgendaEvent[], today: string, currentMinute: number) {
  const weekday = parseLocalDate(today).getDay();
  if (weekday === 0 || weekday === 1) return { capacity: 0, occupied: 0, remaining: 0, windows: [] as Array<[number, number]> };

  const workPeriods: Array<[number, number]> = [[9 * 60, 12 * 60], [13 * 60, 18 * 60]];
  const busy = events
    .filter((event) => {
      if (!isAppointmentEvent(event) || !event.start.includes("T") || !event.end.includes("T")) return false;
      return eventDateKey(event.start) === today && eventDateKey(event.end) === today;
    })
    .map((event) => [eventClockMinutes(event.start), eventClockMinutes(event.end)] as [number, number]);
  const freeWindows: Array<[number, number]> = [];
  let occupied = 0;

  for (const [periodStart, periodEnd] of workPeriods) {
    const clippedBusy = mergeIntervals(busy
      .map(([start, end]) => [Math.max(start, periodStart), Math.min(end, periodEnd)] as [number, number])
      .filter(([start, end]) => end > start));
    let cursor = periodStart;
    for (const [start, end] of clippedBusy) {
      if (start > cursor) freeWindows.push([cursor, start]);
      occupied += end - Math.max(cursor, start);
      cursor = Math.max(cursor, end);
    }
    if (cursor < periodEnd) freeWindows.push([cursor, periodEnd]);
  }

  const windows = freeWindows
    .filter(([, end]) => end > currentMinute)
    .map(([start, end]) => [Math.max(start, currentMinute), end] as [number, number]);
  const remaining = windows.reduce((sum, [start, end]) => sum + end - start, 0);

  return { capacity: 480, occupied, remaining, windows };
}

function comparisonPercent(current: number, previous: number, hasPreviousRows: boolean) {
  if (!hasPreviousRows || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function IndicatorCard({
  icon: Icon,
  label,
  value,
  caption,
  tone = "brown",
  comparison,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  caption: string;
  tone?: keyof typeof cardColors;
  comparison?: number | null;
}) {
  return (
    <article className={`min-w-0 rounded-2xl border p-4 shadow-[0_8px_24px_rgba(73,52,38,0.04)] ${cardColors[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#806b56]">{label}</p>
        <Icon aria-hidden="true" className="size-4 shrink-0 text-[#bd852f]" />
      </div>
      <p className="mt-3 truncate text-xl font-bold text-[#493426]" title={value}>{value}</p>
      <div className="mt-2 flex min-h-5 flex-wrap items-center gap-1 text-[11px] font-semibold text-[#806b56]">
        {comparison === undefined ? (
          <span>{caption}</span>
        ) : comparison === null ? (
          <span>{caption ? "Sem base comparável" : "Comparação indisponível"}</span>
        ) : (
          <>
            {comparison >= 0
              ? <ArrowUpRight aria-hidden="true" className="size-3 text-[#258342]" />
              : <ArrowDownRight aria-hidden="true" className="size-3 text-[#c44737]" />}
            <span className={comparison >= 0 ? "text-[#258342]" : "text-[#c44737]"}>{comparison >= 0 ? "+" : ""}{comparison.toFixed(1)}%</span>
            <span>{caption}</span>
          </>
        )}
      </div>
    </article>
  );
}

function OverviewSection({ title, icon: Icon, action, children }: {
  title: string;
  icon: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#ead5bb] bg-white p-4 shadow-[0_12px_30px_rgba(73,52,38,0.05)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold text-[#493426]">
          <Icon aria-hidden="true" className="size-4 text-[#bf8733]" />{title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function OverviewDashboard({
  events,
  agendaError,
  agendaLoading,
}: {
  events: AgendaEvent[];
  agendaError: string | null;
  agendaLoading: boolean;
}) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());
  const [chartGranularity, setChartGranularity] = useState<"month" | "year">("month");
  const [customStart, setCustomStart] = useState(() => localDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12)));
  const [customEnd, setCustomEnd] = useState(() => localDateKey(new Date()));
  const [goals, setGoals] = useState<GoalSettings>(DEFAULT_GOALS);
  const [goalsReady, setGoalsReady] = useState(false);
  const [agendaHistory, setAgendaHistory] = useState<AgendaEvent[]>([]);
  const [agendaHistoryError, setAgendaHistoryError] = useState<string | null>(null);
  const [agendaHistoryLoading, setAgendaHistoryLoading] = useState(true);
  const [financeCategories, setFinanceCategories] = useState<FinanceCategory[]>([]);
  const [financeCategoriesError, setFinanceCategoriesError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadTransactions() {
      setLoading(true);
      setError("");
      const pageSize = 1000;
      const data: Array<Record<string, unknown>> = [];
      let fetchError: { message: string } | null = null;
      for (let offset = 0; ; offset += pageSize) {
        const page = await supabase
          .from("clinic_transactions")
          .select("*")
          .order("date", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (page.error) {
          fetchError = page.error;
          break;
        }
        const pageRows = (page.data as Array<Record<string, unknown>> | null) ?? [];
        data.push(...pageRows);
        if (pageRows.length < pageSize) break;
      }

      if (!active) return;
      if (fetchError) {
        setError(`Não foi possível carregar os lançamentos: ${fetchError.message}`);
      } else {
        setTransactions(data.map((row) => ({
          id: Number(row.id),
          month: String(row.month ?? ""),
          date: String(row.date ?? ""),
          description: String(row.description ?? ""),
          category: String(row.category ?? "Outros"),
          type: row.type === "Receita" ? "Receita" : "Despesa",
          value: String(row.value ?? ""),
          discount: String(row.discount ?? ""),
          juros: String(row.juros ?? ""),
          transactionStatus: (row.transaction_status as Transaction["transactionStatus"]) ?? null,
          financeCategoryId: typeof row.finance_category_id === "number" ? row.finance_category_id : null,
          financeCatalogId: typeof row.finance_catalog_id === "number" ? row.finance_catalog_id : null,
          machineCode: typeof row.machine_code === "string" ? row.machine_code : null,
          unitCostSnapshot: typeof row.unit_cost_snapshot === "number" ? row.unit_cost_snapshot : null,
          paymentStatus: row.payment_status === "pending" || row.payment_status === "paid" || row.payment_status === "partial" || row.payment_status === "overdue"
            ? row.payment_status
            : null,
        })));
      }
      setLoading(false);
    }
    void loadTransactions();
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function loadFinanceCategories() {
      const { data, error: categoryError } = await supabase
        .from("clinic_finance_categories")
        .select("id, name, expense_nature")
        .eq("is_active", true);
      if (!active) return;
      if (categoryError) {
        setFinanceCategories([]);
        setFinanceCategoriesError(`Classificações financeiras indisponíveis: ${categoryError.message}`);
        return;
      }
      setFinanceCategories((data ?? []).map((row) => ({
        id: Number(row.id),
        name: String(row.name),
        expenseNature: row.expense_nature === "fixed" || row.expense_nature === "variable" ? row.expense_nature : "unknown",
      })));
      setFinanceCategoriesError(null);
    }
    void loadFinanceCategories();
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    async function loadAgendaHistory() {
      setAgendaHistoryLoading(true);
      try {
        const response = await fetch("/api/agenda?history=all");
        const data = await response.json();
        if (!response.ok || data.error) throw new Error(data.error ?? `Erro HTTP ${response.status}`);
        if (active) {
          setAgendaHistory(data.events ?? []);
          setAgendaHistoryError(null);
        }
      } catch (historyError) {
        if (active) {
          setAgendaHistory([]);
          setAgendaHistoryError(historyError instanceof Error ? historyError.message : "Não foi possível carregar o histórico da agenda.");
        }
      } finally {
        if (active) setAgendaHistoryLoading(false);
      }
    }
    void loadAgendaHistory();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(GOALS_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<GoalSettings>;
        setGoals({
          daily: Number.isFinite(parsed.daily) && Number(parsed.daily) >= 0 ? Number(parsed.daily) : DEFAULT_GOALS.daily,
          monthly: Number.isFinite(parsed.monthly) && Number(parsed.monthly) >= 0 ? Number(parsed.monthly) : DEFAULT_GOALS.monthly,
          monthlyGoals: Array.from({ length: 12 }, (_, index) => {
            const value = Array.isArray(parsed.monthlyGoals) ? Number(parsed.monthlyGoals[index]) : Number.NaN;
            return Number.isFinite(value) && value >= 0 ? value : Number(parsed.monthly) >= 0 ? Number(parsed.monthly) : DEFAULT_GOALS.monthly;
          }),
          monthlyGrowthPercent: Number.isFinite(parsed.monthlyGrowthPercent) ? Math.max(-100, Number(parsed.monthlyGrowthPercent)) : DEFAULT_GOALS.monthlyGrowthPercent,
          annualGrowthPercent: Number.isFinite(parsed.annualGrowthPercent) ? Math.max(-100, Number(parsed.annualGrowthPercent)) : DEFAULT_GOALS.annualGrowthPercent,
        });
      }
    } catch (storageError) {
      console.error("Não foi possível carregar as metas locais da visão geral:", storageError);
    }
    setGoalsReady(true);
  }, []);

  useEffect(() => {
    if (!goalsReady) return;
    try {
      window.localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
    } catch (storageError) {
      console.error("Não foi possível salvar as metas locais da visão geral:", storageError);
    }
  }, [goals, goalsReady]);

  const now = new Date();
  const today = localDateKey(now);
  const currentMinute = eventClockMinutes(now.toISOString());
  const selectedRange = useMemo(
    () => rangeForMode(periodMode, today, customStart, customEnd, selectedYear),
    [periodMode, today, customStart, customEnd, selectedYear],
  );
  const activeTransactions = useMemo(
    () => transactions.filter((row) => row.transactionStatus !== "canceled" && row.transactionStatus !== "missed"),
    [transactions],
  );
  const selectedRows = useMemo(() => activeTransactions.filter((row) => {
    const date = transactionDate(row);
    return date && date >= selectedRange.start && date <= selectedRange.end;
  }), [activeTransactions, selectedRange]);
  const previousRange = useMemo(() => {
    if (periodMode === "year") {
      return {
        start: `${selectedYear - 1}-01-01`,
        end: selectedYear === Number(today.slice(0, 4))
          ? `${selectedYear - 1}${today.slice(4)}`
          : `${selectedYear - 1}-12-31`,
      };
    }
    const dayCount = daysBetweenInclusive(selectedRange.start, selectedRange.end);
    const end = addDays(parseLocalDate(selectedRange.start), -1);
    return { start: localDateKey(addDays(end, -(dayCount - 1))), end: localDateKey(end) };
  }, [periodMode, selectedYear, today, selectedRange]);
  const previousRows = useMemo(() => activeTransactions.filter((row) => {
    const date = transactionDate(row);
    return date && date >= previousRange.start && date <= previousRange.end;
  }), [activeTransactions, previousRange]);
  const totals = useMemo(() => selectedRows.reduce((result, row) => {
    const value = rowAmount(row);
    if (row.type === "Receita") result.revenue += value;
    else result.expenses += value;
    return result;
  }, { revenue: 0, expenses: 0 }), [selectedRows]);
  const revenueEntryCount = selectedRows.filter((row) => row.type === "Receita" && rowAmount(row) > 0).length;
  const averageRevenueEntry = revenueEntryCount > 0 ? totals.revenue / revenueEntryCount : null;
  const breakEven = totals.expenses;
  const breakEvenShortfall = Math.max(0, breakEven - totals.revenue);
  const previousTotals = useMemo(() => previousRows.reduce((result, row) => {
    const value = rowAmount(row);
    if (row.type === "Receita") result.revenue += value;
    else result.expenses += value;
    return result;
  }, { revenue: 0, expenses: 0 }), [previousRows]);
  const previousHasEntries = previousRows.length > 0;
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthRows = activeTransactions.filter((row) => transactionDate(row) >= monthStart && transactionDate(row) <= today && row.type === "Receita");
  const monthRevenue = monthRows.reduce((sum, row) => sum + rowAmount(row), 0);
  const todayRevenue = activeTransactions
    .filter((row) => transactionDate(row) === today && row.type === "Receita")
    .reduce((sum, row) => sum + rowAmount(row), 0);
  const currentMonthDays = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate();
  const businessDaysInMonth = Array.from({ length: currentMonthDays }, (_, index) => index + 1)
    .filter((day) => {
      const weekday = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, day).getDay();
      return weekday !== 0 && weekday !== 1;
    }).length;
  const elapsedBusinessDays = Array.from({ length: Number(today.slice(8, 10)) }, (_, index) => index + 1)
    .filter((day) => {
      const weekday = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, day).getDay();
      return weekday !== 0 && weekday !== 1;
    }).length;
  const todayWeekday = now.getDay();
  const includeTodayInRemainingDays = todayWeekday !== 0 && todayWeekday !== 1 && currentMinute < 18 * 60;
  const remainingBusinessDays = Math.max(0, businessDaysInMonth - elapsedBusinessDays + Number(includeTodayInRemainingDays));
  const currentMonthGoal = goals.monthlyGoals[Number(today.slice(5, 7)) - 1] ?? goals.monthly;
  const selectedGoal = useMemo(() => {
    let target = 0;
    const cursor = new Date(Number(selectedRange.start.slice(0, 4)), Number(selectedRange.start.slice(5, 7)) - 1, 1, 12);
    const final = new Date(Number(selectedRange.end.slice(0, 4)), Number(selectedRange.end.slice(5, 7)) - 1, 1, 12);
    while (cursor <= final) {
      const month = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
      const monthDays = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
      const startDay = month === selectedRange.start.slice(0, 7) ? Number(selectedRange.start.slice(8, 10)) : 1;
      const endDay = month === selectedRange.end.slice(0, 7) ? Number(selectedRange.end.slice(8, 10)) : monthDays;
      const monthGoal = goals.monthlyGoals[cursor.getMonth()] ?? goals.monthly;
      target += monthGoal * Math.max(0, endDay - startDay + 1) / monthDays;
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return target;
  }, [selectedRange, goals.monthlyGoals, goals.monthly]);
  const goalProgress = selectedGoal > 0 ? Math.min(100, totals.revenue / selectedGoal * 100) : null;
  const dailyGoalProgress = goals.daily > 0 ? Math.min(100, todayRevenue / goals.daily * 100) : null;
  const projectedRevenue = elapsedBusinessDays > 0 ? monthRevenue / elapsedBusinessDays * businessDaysInMonth : null;
  const remainingGoal = Math.max(0, selectedGoal - totals.revenue);
  const dailyRequired = remainingBusinessDays > 0 ? Math.max(0, currentMonthGoal - monthRevenue) / remainingBusinessDays : null;
  const monthlyHistory = useMemo<MonthlyHistoryPoint[]>(() => summarizeClinicMonthlyHistory(transactions, today).map((month) => {
    const date = parseLocalDate(`${month.month}-01`);
    return {
      key: month.month,
      label: date.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(".", ""),
      revenue: month.revenue,
      expenses: month.expenses,
      balance: month.balance,
      revenueChange: month.revenueChange,
      expensesChange: month.expensesChange,
      balanceChange: month.balanceChange,
    };
  }), [transactions, today]);
  const annualProjection = useMemo(() => projectClinicAnnualRevenue({
    monthlyHistory: monthlyHistory.map((entry) => ({ month: entry.key, revenue: entry.revenue })),
    year: Number(today.slice(0, 4)),
    today,
    currentMonthRevenue: monthRevenue,
    currentMonthProjection: projectedRevenue ?? currentMonthGoal,
    monthlyGoal: goals.monthly,
    monthlyGoals: goals.monthlyGoals,
    monthlyGrowthPercent: goals.monthlyGrowthPercent,
    annualGrowthPercent: goals.annualGrowthPercent,
  }), [monthlyHistory, today, monthRevenue, projectedRevenue, currentMonthGoal, goals.monthly, goals.monthlyGoals, goals.monthlyGrowthPercent, goals.annualGrowthPercent]);
  const chartPoints = useMemo(
    () => dateRangeChartPoints(selectedRows, selectedRange.start, selectedRange.end, chartGranularity),
    [selectedRows, selectedRange, chartGranularity],
  );
  const clientSummary = useMemo(
    () => summarizeClinicClientsInPeriod(agendaHistory, selectedRange.start, selectedRange.end, new Date()),
    [agendaHistory, selectedRange],
  );
  const dreSummary = useMemo(
    () => summarizeClinicDre(selectedRows, financeCategories.map((category) => ({
      name: category.name,
      expenseNature: category.expenseNature,
    }))),
    [selectedRows, financeCategories],
  );
  const paymentDataAvailable = selectedRows.length > 0
    && selectedRows.every((row) => row.paymentStatus !== null && row.paymentStatus !== undefined && row.paymentStatus !== "partial");
  const payables = paymentDataAvailable
    ? selectedRows.filter((row) => row.type === "Despesa" && (row.paymentStatus === "pending" || row.paymentStatus === "overdue")).reduce((sum, row) => sum + rowAmount(row), 0)
    : null;
  const receivables = paymentDataAvailable
    ? selectedRows.filter((row) => row.type === "Receita" && (row.paymentStatus === "pending" || row.paymentStatus === "overdue")).reduce((sum, row) => sum + rowAmount(row), 0)
    : null;
  const cashflowGroups = useMemo(() => [30, 60, 90].map((days) => {
    const end = localDateKey(addDays(parseLocalDate(today), days));
    const rows = activeTransactions.filter((row) => {
      const date = transactionDate(row);
      return date > today && date <= end;
    });
    return {
      label: `Próximos ${days} dias`,
      revenue: rows.filter((row) => row.type === "Receita").reduce((sum, row) => sum + rowAmount(row), 0),
      expenses: rows.filter((row) => row.type === "Despesa").reduce((sum, row) => sum + rowAmount(row), 0),
    };
  }), [activeTransactions, today]);
  const futureTransactionCount = activeTransactions.filter((row) => transactionDate(row) > today).length;
  const expenseGroups = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of selectedRows) {
      if (row.type !== "Despesa" || rowAmount(row) <= 0) continue;
      const category = row.category.trim() || "Outras despesas";
      grouped.set(category, (grouped.get(category) ?? 0) + rowAmount(row));
    }
    const total = Array.from(grouped.values()).reduce((sum, value) => sum + value, 0);
    return Array.from(grouped.entries())
      .map(([label, amount]) => ({ label, amount, percent: total > 0 ? amount / total * 100 : 0 }))
      .sort((a, b) => b.amount - a.amount);
  }, [selectedRows]);
  const revenueCategoryGroups = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of selectedRows) {
      if (row.type !== "Receita" || rowAmount(row) <= 0) continue;
      const category = row.category.trim() || "Outras receitas";
      grouped.set(category, (grouped.get(category) ?? 0) + rowAmount(row));
    }
    return [...grouped.entries()]
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [selectedRows]);
  const previousExpenseGroups = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const row of previousRows) {
      if (row.type !== "Despesa" || rowAmount(row) <= 0) continue;
      const category = row.category.trim() || "Outras despesas";
      grouped.set(category, (grouped.get(category) ?? 0) + rowAmount(row));
    }
    return grouped;
  }, [previousRows]);
  const productGroups = useMemo(() => {
    const groups = summarizeClinicRevenueByService(selectedRows, []);
    const total = groups.reduce((sum, item) => sum + item.amount, 0);
    return groups.map((item) => ({
      label: item.label,
      amount: item.amount,
      records: item.count,
      percent: total > 0 ? item.amount / total * 100 : 0,
    }));
  }, [selectedRows]);
  const availability = useMemo(() => availabilityForDay(events, today, currentMinute), [events, today, currentMinute]);
  const periodLabel = periodMode === "day" ? "Hoje"
    : periodMode === "week" ? "Esta semana"
      : periodMode === "month" ? "Este mês"
        : periodMode === "year" ? `Ano ${selectedYear}`
          : "Período personalizado";
  const periodIsPartial = periodMode === "month" || (periodMode === "year" && selectedYear === Number(today.slice(0, 4)));
  const hasSelectionRows = selectedRows.length > 0;

  function printReport() {
    window.print();
  }

  function updateMonthlyGoal(index: number, rawValue: string) {
    const value = Math.max(0, Number(rawValue) || 0);
    setGoals((current) => ({
      ...current,
      monthly: index === Number(today.slice(5, 7)) - 1 ? value : current.monthly,
      monthlyGoals: current.monthlyGoals.map((goal, monthIndex) => monthIndex === index ? value : goal),
    }));
  }

  function updateCurrentMonthlyGoal(rawValue: string) {
    const value = Math.max(0, Number(rawValue) || 0);
    const currentMonthIndex = Number(today.slice(5, 7)) - 1;
    setGoals((current) => ({
      ...current,
      monthly: value,
      monthlyGoals: current.monthlyGoals.map((goal, monthIndex) => monthIndex === currentMonthIndex ? value : goal),
    }));
  }

  const comparisonRowsExist = previousHasEntries && hasSelectionRows;
  const revenueChange = comparisonRowsExist
    ? comparisonPercent(totals.revenue, previousTotals.revenue, previousHasEntries)
    : null;
  const expenseChange = comparisonRowsExist
    ? comparisonPercent(totals.expenses, previousTotals.expenses, previousHasEntries)
    : null;
  const balanceChange = comparisonRowsExist
    ? comparisonPercent(totals.revenue - totals.expenses, previousTotals.revenue - previousTotals.expenses, previousHasEntries)
    : null;

  return (
    <div className="overview-dashboard mx-auto flex w-full max-w-[1500px] flex-col gap-5 text-[#493426]">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .overview-dashboard, .overview-dashboard * { visibility: visible !important; }
          .overview-dashboard { position: absolute !important; inset: 0 !important; width: 100% !important; max-width: none !important; padding: 12px !important; background: white !important; }
          .overview-no-print { display: none !important; }
          .overview-dashboard section, .overview-dashboard article { break-inside: avoid; box-shadow: none !important; }
        }
      `}</style>
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ead5bb] bg-[linear-gradient(115deg,#fff9f0,#fff)] p-5 shadow-[0_12px_30px_rgba(73,52,38,0.05)] md:flex-row md:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.23em] text-[#bd852f]">Painel financeiro e comercial</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#493426] sm:text-3xl">Visão Geral</h2>
          <p className="mt-1 text-sm text-[#806b56]">Indicadores calculados dos lançamentos e da agenda existentes.</p>
        </div>
        <div className="overview-no-print flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="overview-period">Período do relatório</label>
          <select
            id="overview-period"
            value={periodMode}
            onChange={(event) => setPeriodMode(event.target.value as PeriodMode)}
            className="rounded-xl border border-[#ead5bb] bg-white px-3 py-2.5 text-sm font-semibold text-[#493426] outline-none focus:border-[#c99746]"
          >
            <option value="day">Hoje</option>
            <option value="week">Esta semana</option>
            <option value="month">Este mês</option>
            <option value="year">Ano</option>
            <option value="custom">Personalizado</option>
          </select>
          {periodMode === "year" && (
            <label className="sr-only" htmlFor="overview-year">Ano dos indicadores</label>
          )}
          {periodMode === "year" && (
            <select id="overview-year" value={selectedYear} onChange={(event) => setSelectedYear(Number(event.target.value))} aria-label="Ano dos indicadores" className="rounded-xl border border-[#ead5bb] bg-white px-3 py-2.5 text-sm font-semibold text-[#493426] outline-none focus:border-[#c99746]">
              {Array.from(new Set([Number(today.slice(0, 4)), ...transactions.map((row) => transactionDate(row).slice(0, 4)).filter((year) => /^\d{4}$/.test(year)).map(Number)])).sort((a, b) => b - a).map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          )}
          <button type="button" onClick={printReport} className="inline-flex items-center gap-2 rounded-xl bg-[#c99746] px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-[#ad7931]">
            <Download className="size-4" />PDF / Imprimir
          </button>
        </div>
      </header>

      {periodMode === "custom" && (
        <div className="overview-no-print flex flex-wrap items-end gap-3 rounded-xl border border-[#ead5bb] bg-white p-3">
          <label className="grid gap-1 text-xs font-semibold text-[#806b56]">De
            <input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} className="rounded-lg border border-[#ead5bb] px-3 py-2 text-sm text-[#493426]" />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Até
            <input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} className="rounded-lg border border-[#ead5bb] px-3 py-2 text-sm text-[#493426]" />
          </label>
        </div>
      )}

      {periodIsPartial && (
        <div className="flex items-start gap-2 rounded-xl border border-[#ead5bb] bg-[#fff7e9] px-4 py-3 text-xs leading-5 text-[#76592e]">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {periodMode === "month"
            ? `Mês em andamento: comparação feita com os mesmos dias do mês anterior (${formatDate(previousRange.start)} a ${formatDate(previousRange.end)}).`
            : `Ano ${selectedYear} em andamento: os indicadores consideram o acumulado até ${formatDate(today)}.`}
        </div>
      )}

      {loading && <div className="rounded-xl border border-[#ead5bb] bg-white p-6 text-sm text-[#806b56]">Carregando dados financeiros...</div>}
      {error && <div role="alert" className="rounded-xl border border-[#f2d8d1] bg-[#fff5f2] p-4 text-sm text-[#a63d30]">{error}</div>}

      {!loading && !error && (
        <>
          <section aria-label="Indicadores executivos" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            <IndicatorCard icon={Banknote} label="Faturamento do período" value={hasSelectionRows ? formatCurrency(totals.revenue) : "Sem lançamentos"} caption="vs. período anterior" tone="green" comparison={revenueChange} />
            <IndicatorCard
              icon={Scale}
              label="Ponto de equilíbrio"
              value={hasSelectionRows ? formatCurrency(breakEven) : "Sem lançamentos"}
              caption={!hasSelectionRows
                ? "Sem lançamentos no período selecionado"
                : breakEvenShortfall > 0
                  ? `Faltam ${formatCurrency(breakEvenShortfall)} para cobrir as despesas lançadas`
                  : "Faturamento cobre as despesas lançadas"}
              tone={!hasSelectionRows ? "muted" : breakEvenShortfall > 0 ? "red" : "green"}
            />
            <IndicatorCard icon={TrendingDown} label="Despesas do período" value={hasSelectionRows ? formatCurrency(totals.expenses) : "Sem lançamentos"} caption="vs. período anterior" tone="red" comparison={expenseChange} />
            <IndicatorCard icon={Wallet} label="Saldo do período" value={hasSelectionRows ? formatCurrency(totals.revenue - totals.expenses) : "Sem lançamentos"} caption="vs. período anterior" tone={(totals.revenue - totals.expenses) >= 0 ? "green" : "red"} comparison={balanceChange} />
            <IndicatorCard icon={Activity} label="Lucro líquido gerencial" value={dreSummary.result === null ? "Não calculado" : formatCurrency(dreSummary.result)} caption={dreSummary.result === null ? "Custos ou classificações pendentes" : "DRE do período selecionado"} tone={dreSummary.result === null ? "muted" : dreSummary.result >= 0 ? "green" : "red"} />
            <IndicatorCard icon={Target} label="Meta do período" value={formatCurrency(selectedGoal)} caption={goalProgress === null ? "Configure metas mensais" : `${goalProgress.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% atingido · ${formatCurrency(remainingGoal)} faltando`} tone="gold" />
            <IndicatorCard
              icon={ReceiptText}
              label="Ticket médio por venda"
              value={averageRevenueEntry === null ? "Não calculado" : formatCurrency(averageRevenueEntry)}
              caption={averageRevenueEntry === null
                ? "Sem lançamentos de receita no período"
                : `Média de ${revenueEntryCount} lançamento(s) de receita; vendas agrupadas não são identificadas`}
              tone={averageRevenueEntry === null ? "muted" : "brown"}
            />
            <IndicatorCard icon={UsersRound} label="Clientes novas" value={agendaHistoryLoading || agendaHistoryError ? "Não calculado" : String(clientSummary.newClients)} caption={agendaHistoryError ?? "Pelo primeiro nome do agendamento; demais palavras são desconsideradas"} tone={agendaHistoryError ? "muted" : "green"} />
            <IndicatorCard icon={RefreshCw} label="Clientes recorrentes" value={agendaHistoryLoading || agendaHistoryError ? "Não calculado" : String(clientSummary.returningClients)} caption={agendaHistoryError ?? "Pelo primeiro nome do agendamento; demais palavras são desconsideradas"} tone={agendaHistoryError ? "muted" : "gold"} />
            <IndicatorCard icon={TrendingUp} label="Crescimento do faturamento" value={revenueChange === null ? "Não calculado" : `${revenueChange >= 0 ? "+" : ""}${revenueChange.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`} caption="vs. período anterior equivalente" tone={revenueChange === null ? "muted" : revenueChange >= 0 ? "green" : "red"} />
          </section>

          <div className="grid gap-4 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <OverviewSection title={`Evolução financeira · ${periodLabel}`} icon={BarChart3} action={(
                <label className="overview-no-print flex items-center gap-2 text-[11px] font-semibold text-[#806b56]">
                  Agrupar por
                  <select value={chartGranularity} onChange={(event) => setChartGranularity(event.target.value as "month" | "year")} aria-label="Agrupar evolução financeira por" className="rounded-lg border border-[#ead5bb] bg-white px-2 py-1.5">
                    <option value="month">Mês</option><option value="year">Ano</option>
                  </select>
                </label>
              )}>
                {chartPoints.some((point) => point.revenue || point.expenses) ? <ExecutiveChart points={chartPoints} /> : <p className="grid min-h-48 place-items-center text-sm text-[#927d67]">Sem lançamentos financeiros no período.</p>}
                {periodIsPartial && <p className="mt-2 text-[11px] text-[#927d67]">Período parcial até {formatDate(selectedRange.end)}.</p>}
              </OverviewSection>
            </div>
            <div className="xl:col-span-5">
              <OverviewSection title="Receitas por protocolo e serviço" icon={Waves}>
                {productGroups.length ? (
                  <div className="grid items-center gap-4 sm:grid-cols-[minmax(120px,0.8fr)_1.2fr]">
                    <DonutChart groups={productGroups} total={productGroups.reduce((sum, group) => sum + group.amount, 0)} label="Receitas" />
                    <div className="space-y-2">
                      {productGroups.slice(0, 7).map((product, index) => {
                        const total = productGroups.reduce((sum, group) => sum + group.amount, 0);
                        return <div key={product.label} className="flex items-start justify-between gap-2 text-[11px]">
                          <span className="min-w-0 truncate font-semibold text-[#493426]"><i className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: ["#d94691", "#f0ac32", "#7956aa", "#f39b29", "#87521d", "#8d9c67", "#c87853"][index % 7] }} />{product.label}</span>
                          <span className="shrink-0 text-right text-[#806b56]">{(product.amount / total * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%<br />{formatCurrency(product.amount)}</span>
                        </div>;
                      })}
                    </div>
                  </div>
                ) : <p className="py-8 text-center text-sm text-[#927d67]">Sem receitas descritas no período.</p>}
                <p className="mt-3 text-[10px] text-[#927d67]">Agrupamento por serviço/protocolo; quantidade exibida como lançamentos, não vendas individuais.</p>
              </OverviewSection>
            </div>
            <div className="xl:col-span-12">
              <OverviewSection title="DRE gerencial · Demonstração do resultado" icon={Scale}>
                <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
                  <DreWaterfall summary={dreSummary} />
                  <dl className="divide-y divide-[#f1e8dc] text-xs">
                    <div className="flex justify-between gap-3 py-2"><dt>Receita bruta</dt><dd className="font-semibold">{formatCurrency(dreSummary.grossRevenue)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>(-) Descontos</dt><dd className="font-semibold">{formatCurrency(dreSummary.deductions)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>(+) Acréscimos lançados</dt><dd className="font-semibold">{formatCurrency(dreSummary.otherRevenue)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>Receita líquida</dt><dd className="font-semibold">{formatCurrency(dreSummary.netRevenue)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>(-) Custos de produtos/serviços registrados</dt><dd className="font-semibold">{dreSummary.missingCostRows ? "Não calculado" : formatCurrency(dreSummary.productCosts)}</dd></div>
                    <div className="flex justify-between gap-3 py-2"><dt>(-) Despesas operacionais</dt><dd className="font-semibold">{dreSummary.unclassifiedExpenseRows ? "Classificação pendente" : formatCurrency(dreSummary.totalExpenses)}</dd></div>
                    <div className="flex justify-between gap-3 py-2 text-sm"><dt className="font-bold">Resultado gerencial</dt><dd className="font-bold">{dreSummary.result === null ? "Não calculado" : formatCurrency(dreSummary.result)}</dd></div>
                  </dl>
                </div>
                {financeCategoriesError && <p role="status" className="mt-3 rounded-lg bg-[#fff7e9] p-2 text-[11px] text-[#76592e]">{financeCategoriesError}</p>}
              </OverviewSection>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <OverviewSection title="Saúde financeira" icon={HeartPulse}>
              <dl className="divide-y divide-[#f1e8dc] text-xs">
                <div className="flex items-center justify-between gap-3 py-3"><dt>Margem de resultado gerencial</dt><dd className="font-bold">{dreSummary.marginPercent === null ? "Não calculado" : `${dreSummary.marginPercent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</dd></div>
                <div className="flex items-center justify-between gap-3 py-3"><dt>Reserva em meses de despesa</dt><dd className="font-bold">Não calculado</dd></div>
                <div className="flex items-center justify-between gap-3 py-3"><dt>Contas a pagar pendentes no período</dt><dd className="font-bold">{payables === null ? "Não calculado" : formatCurrency(payables)}</dd></div>
                <div className="flex items-center justify-between gap-3 py-3"><dt>Contas a receber pendentes no período</dt><dd className="font-bold">{receivables === null ? "Não calculado" : formatCurrency(receivables)}</dd></div>
                <div className="flex items-center justify-between gap-3 py-3"><dt>Indicadores de liquidez</dt><dd className="font-bold">Não calculado</dd></div>
              </dl>
              <p className="mt-2 text-[10px] leading-4 text-[#927d67]">Reserva e liquidez dependem do saldo de caixa/bancos e obrigações completas. Pagamentos parciais não são somados porque o valor restante não está separado no cadastro.</p>
            </OverviewSection>
            <OverviewSection title="Fluxo de caixa · próximos 90 dias" icon={Landmark}>
              {futureTransactionCount ? (
                <>
                  <CashflowChart groups={cashflowGroups} />
                  <p className="mt-3 text-[10px] leading-4 text-[#927d67]">Somente lançamentos com data futura cadastrada; os totais de 30, 60 e 90 dias são acumulados. Não representam previsão de entradas/saídas ainda não registradas.</p>
                </>
              ) : <p className="py-8 text-center text-sm text-[#927d67]">Não há lançamentos com data futura para projetar o fluxo de caixa.</p>}
            </OverviewSection>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <OverviewSection title="Metas e sazonalidade" icon={Target}>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Meta diária
                  <input type="number" min="0" step="50" value={goals.daily} onChange={(event) => setGoals((current) => ({ ...current, daily: Math.max(0, Number(event.target.value) || 0) }))} className="rounded-xl border border-[#ead5bb] bg-[#fffdf9] px-3 py-2 text-base font-bold text-[#493426]" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Meta mensal · {new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(parseLocalDate(today))}
                  <input type="number" min="0" step="500" value={currentMonthGoal} onChange={(event) => updateCurrentMonthlyGoal(event.target.value)} className="rounded-xl border border-[#ead5bb] bg-[#fffdf9] px-3 py-2 text-base font-bold text-[#493426]" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Crescimento mensal (%)
                  <input aria-label="Crescimento mensal em porcentagem" type="number" min="-100" step="0.5" value={goals.monthlyGrowthPercent} onChange={(event) => setGoals((current) => ({ ...current, monthlyGrowthPercent: Math.max(-100, Number(event.target.value) || 0) }))} className="rounded-xl border border-[#ead5bb] bg-[#fffdf9] px-3 py-2 text-base font-bold text-[#493426]" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Crescimento anual (%)
                  <input aria-label="Crescimento anual em porcentagem" type="number" min="-100" step="0.5" value={goals.annualGrowthPercent} onChange={(event) => setGoals((current) => ({ ...current, annualGrowthPercent: Math.max(-100, Number(event.target.value) || 0) }))} className="rounded-xl border border-[#ead5bb] bg-[#fffdf9] px-3 py-2 text-base font-bold text-[#493426]" />
                </label>
              </div>
              <div className="mt-4 space-y-4">
                <div>
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs"><span>Hoje · {formatCurrency(todayRevenue)} de {formatCurrency(goals.daily)}</span><strong>{dailyGoalProgress === null ? "Não calculado" : `${dailyGoalProgress.toFixed(1)}%`}</strong></div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#c99746]" style={{ width: `${dailyGoalProgress ?? 0}%` }} /></div>
                </div>
                <div>
                  <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs"><span>Mês · {formatCurrency(monthRevenue)} de {formatCurrency(currentMonthGoal)}</span><strong>{currentMonthGoal > 0 ? `${Math.min(100, monthRevenue / currentMonthGoal * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "Meta não definida"}</strong></div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#26934a]" style={{ width: `${currentMonthGoal > 0 ? Math.min(100, monthRevenue / currentMonthGoal * 100) : 0}%` }} /></div>
                </div>
              </div>
              <div className="mt-4 grid gap-2 rounded-xl bg-[#fff9f0] p-3 text-xs text-[#6f5b42] sm:grid-cols-3">
                <p><span className="block text-[#927d67]">Falta para a meta</span><strong>{formatCurrency(remainingGoal)}</strong></p>
                <p><span className="block text-[#927d67]">Média necessária por dia útil</span><strong>{dailyRequired === null ? "Sem dias úteis restantes" : formatCurrency(dailyRequired)}</strong></p>
                <p><span className="block text-[#927d67]">Projeção estimada</span><strong>{projectedRevenue === null ? "Não calculada" : formatCurrency(projectedRevenue)}</strong></p>
              </div>
              <div className="mt-5 border-t border-[#eadfce] pt-4">
                <h4 className="text-sm font-bold text-[#493426]">Meta e projeção anual · {annualProjection.year}</h4>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  <article className="rounded-xl border border-[#ead8bd] bg-[#fff9f0] p-3">
                    <p className="text-[11px] text-[#927d67]">Meta anual de faturamento · 12 metas mensais</p>
                    <p className="mt-1 text-sm font-bold text-[#493426]">{formatCurrency(annualProjection.annualGoal)}</p>
                  </article>
                  <article className="rounded-xl border border-[#d2e7d2] bg-[#f3faf1] p-3">
                    <p className="text-[11px] text-[#66836a]">Faturamento realizado no ano · {annualProjection.progressPercent === null ? "meta não definida" : `${annualProjection.progressPercent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da meta`}</p>
                    <p className="mt-1 text-sm font-bold text-[#315b3b]">{formatCurrency(annualProjection.actualToDate)}</p>
                  </article>
                  <article className="rounded-xl border border-[#ead8bd] bg-[#fff9f0] p-3">
                    <p className="text-[11px] text-[#927d67]">{annualProjection.actualToDate < annualProjection.annualGoal ? "Falta para a meta anual" : "Meta anual atingida"}</p>
                    <p className="mt-1 text-sm font-bold text-[#493426]">{annualProjection.actualToDate < annualProjection.annualGoal ? formatCurrency(annualProjection.remainingToGoal) : `Superada em ${formatCurrency(annualProjection.actualToDate - annualProjection.annualGoal)}`}</p>
                  </article>
                  <article className="rounded-xl border border-[#ead8bd] bg-[#fff9f0] p-3">
                    <p className="text-[11px] text-[#927d67]">Projeção até dezembro · {annualProjection.year}</p>
                    <p className="mt-1 text-sm font-bold text-[#493426]">{formatCurrency(annualProjection.annualProjection)}</p>
                    <p className={`mt-1 text-[10px] ${annualProjection.projectionDifference >= 0 ? "text-[#258342]" : "text-[#c44737]"}`}>{annualProjection.projectionDifference >= 0 ? "Acima" : "Abaixo"} da meta em {formatCurrency(Math.abs(annualProjection.projectionDifference))}</p>
                  </article>
                  <article className="rounded-xl border border-[#ead8bd] bg-[#fff9f0] p-3">
                    <p className="text-[11px] text-[#927d67]">Meta anual de faturamento · {annualProjection.year + 1}</p>
                    <p className="mt-1 text-sm font-bold text-[#493426]">{formatCurrency(annualProjection.nextYearGoal)}</p>
                  </article>
                  <article className="rounded-xl border border-[#ead8bd] bg-[#fff9f0] p-3">
                    <p className="text-[11px] text-[#927d67]">Projeção anual · {annualProjection.year + 1}</p>
                    <p className="mt-1 text-sm font-bold text-[#493426]">{formatCurrency(annualProjection.nextYearProjection)}</p>
                  </article>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#eadfce] text-[10px] uppercase tracking-wide text-[#927d67]">
                        <th className="px-3 py-2 font-semibold">Mês</th>
                        <th className="px-3 py-2 font-semibold">Meta de faturamento</th>
                        <th className="px-3 py-2 font-semibold">Realizado / projeção</th>
                        <th className="px-3 py-2 font-semibold">Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {annualProjection.months.map((monthPoint) => {
                        const monthDate = parseLocalDate(`${monthPoint.month}-01`);
                        const monthName = monthDate.toLocaleDateString("pt-BR", { month: "long" });
                        const statusLabel = monthPoint.status === "realizado"
                          ? "Realizado"
                          : monthPoint.status === "atual"
                            ? `${formatCurrency(monthPoint.realizedRevenue ?? 0)} realizado`
                            : "Futuro";
                        return (
                          <tr key={monthPoint.month} className="border-b border-[#f1e8dc] last:border-0">
                            <th scope="row" className="whitespace-nowrap px-3 py-2 font-semibold capitalize text-[#493426]">{monthName}</th>
                            <td className="px-3 py-2">
                              <label className="sr-only" htmlFor={`monthly-goal-${monthPoint.month}`}>Meta de faturamento para {monthName}</label>
                              <input id={`monthly-goal-${monthPoint.month}`} aria-label={`Meta de faturamento para ${monthName}`} type="number" min="0" step="500" value={monthPoint.goal} onChange={(event) => updateMonthlyGoal(monthDate.getMonth(), event.target.value)} className="w-32 rounded-lg border border-[#ead5bb] bg-white px-2 py-1.5" />
                            </td>
                            <td className="px-3 py-2 font-semibold text-[#493426]">{formatCurrency(monthPoint.revenue)}</td>
                            <td className="px-3 py-2 text-[#765f48]">
                              {statusLabel}
                              <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-[#f1e8dc]">
                                <div className={`h-full ${monthPoint.status === "projetado" ? "bg-[#c99746]" : "bg-[#389456]"}`} style={{ width: `${monthPoint.goal > 0 ? Math.min(100, (monthPoint.realizedRevenue ?? monthPoint.revenue) / monthPoint.goal * 100) : 0}%` }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <p className="mt-3 text-[11px] leading-5 text-[#927d67]">Metas mensais e percentuais salvos neste navegador. O crescimento mensal é composto a partir da projeção do mês atual; o anual é aplicado à meta e à projeção do próximo ano. Dias úteis seguem a agenda da clínica (terça a sábado).</p>
            </OverviewSection>

            <OverviewSection title="Despesas por categoria" icon={PieChart}>
              {expenseGroups.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#927d67]">Sem despesas categorizadas no período selecionado.</p>
              ) : (
                <div className="grid items-center gap-4 sm:grid-cols-[minmax(120px,0.8fr)_1.2fr]">
                  <DonutChart groups={expenseGroups} total={expenseGroups.reduce((sum, group) => sum + group.amount, 0)} label="Despesas" />
                  <div className="space-y-2">
                    {expenseGroups.slice(0, 8).map((group, index) => {
                      const previous = previousExpenseGroups.get(group.label) ?? 0;
                      const change = percentageChange(group.amount, previous);
                      return <div key={group.label} className="text-[11px]">
                        <div className="flex items-start justify-between gap-2">
                          <span className="truncate font-semibold text-[#493426]"><i className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: ["#8b5636", "#c99746", "#d9a65d", "#8d9c67", "#bc7753", "#e7c7a6", "#c5a988", "#7956aa"][index] }} />{group.label}</span>
                          <span className="shrink-0 text-right text-[#806b56]">{group.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% · {formatCurrency(group.amount)}<br />{change === null ? "Sem base anterior" : `${change >= 0 ? "+" : ""}${change.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs. período anterior`}</span>
                        </div>
                      </div>;
                    })}
                  </div>
                </div>
              )}
              <p className="mt-3 text-[11px] leading-5 text-[#927d67]">Comparação com o período anterior equivalente. Categorias exibidas conforme registradas nos lançamentos.</p>
            </OverviewSection>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <OverviewSection title="Produtos e serviços" icon={BarChart3}>
              {productGroups.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#927d67]">Sem receitas descritas no período.</p>
              ) : (
                <div className="space-y-2">
                  {productGroups.map((product) => (
                    <div key={product.label} className="grid grid-cols-[minmax(90px,0.8fr)_2fr_auto] items-center gap-3 text-xs">
                      <span className="truncate font-bold">{product.label}</span>
                      <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#c99746]" style={{ width: `${product.percent}%` }} /></div>
                      <span className="text-right font-semibold">{formatCurrency(product.amount)} <span className="text-[#927d67]">({product.percent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)</span></span>
                    </div>
                  ))}
                  <div className="mt-4 border-t border-[#f1e8dc] pt-3">
                    <p className="mb-2 text-[11px] font-bold text-[#493426]">Faturamento por categoria</p>
                    <div className="flex flex-wrap gap-2">{revenueCategoryGroups.map((group) => (
                      <span key={group.label} className="rounded-full bg-[#fff9f0] px-3 py-1.5 text-[10px] text-[#765f48]">{group.label} · {formatCurrency(group.amount)}</span>
                    ))}</div>
                  </div>
                  <p className="pt-2 text-[11px] leading-5 text-[#927d67]">Somente lançamentos do período selecionado. Preservadas as distinções Fiorini e Sunray; os valores históricos não são recalculados. Quantidade apresentada como número de lançamentos, não como vendas ou clientes únicas.</p>
                  <p className="text-[11px] text-[#927d67]">{productGroups.reduce((sum, product) => sum + product.records, 0)} lançamentos de receita nas categorias listadas.</p>
                </div>
              )}
            </OverviewSection>

            <OverviewSection title="Alertas e leitura dos dados" icon={AlertCircle}>
              <ul className="space-y-2 text-sm">
                {goalProgress !== null && goalProgress < 100 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff7e9] p-3 text-[#76592e]"><Target className="mt-0.5 size-4 shrink-0" /><span>Faltam {formatCurrency(remainingGoal)} para a meta de faturamento do período selecionado.</span></li>
                )}
                {expenseChange !== null && expenseChange > 0 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff5f2] p-3 text-[#a63d30]"><TrendingUp className="mt-0.5 size-4 shrink-0" /><span>Despesas aumentaram {expenseChange.toFixed(1)}% em relação ao período anterior equivalente.</span></li>
                )}
                {revenueChange !== null && revenueChange !== 0 && (
                  <li className={`flex gap-2 rounded-xl p-3 ${revenueChange > 0 ? "bg-[#f3faf1] text-[#356a43]" : "bg-[#fff5f2] text-[#a63d30]"}`}><TrendingUp className="mt-0.5 size-4 shrink-0" /><span>Faturamento {revenueChange > 0 ? "cresceu" : "caiu"} {Math.abs(revenueChange).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% vs. período anterior equivalente.</span></li>
                )}
                {totals.expenses === 0 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff7e9] p-3 text-[#76592e]"><AlertCircle className="mt-0.5 size-4 shrink-0" /><span>Nenhuma despesa com valor foi registrada no período selecionado.</span></li>
                )}
                {productGroups[0] && (
                  <li className="flex gap-2 rounded-xl bg-[#f3faf1] p-3 text-[#356a43]"><TrendingUp className="mt-0.5 size-4 shrink-0" /><span>{productGroups[0].label} lidera as receitas listadas, com {productGroups[0].percent.toFixed(1)}% do total descrito.</span></li>
                )}
                {dreSummary.result === null && (
                  <li className="flex gap-2 rounded-xl bg-[#fff7e9] p-3 text-[#76592e]"><AlertCircle className="mt-0.5 size-4 shrink-0" /><span>Resultado gerencial pendente: {dreSummary.missingCostRows ? `${dreSummary.missingCostRows} custo(s) unitário(s) sem cadastro` : ""}{dreSummary.missingCostRows && dreSummary.unclassifiedExpenseRows ? " e " : ""}{dreSummary.unclassifiedExpenseRows ? `${dreSummary.unclassifiedExpenseRows} despesa(s) sem natureza fixa/variável` : ""}{!dreSummary.missingCostRows && !dreSummary.unclassifiedExpenseRows ? "faltam receitas classificadas no período" : ""}.</span></li>
                )}
                {payables !== null && payables > 0 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff7e9] p-3 text-[#76592e]"><CalendarDays className="mt-0.5 size-4 shrink-0" /><span>{formatCurrency(payables)} em contas a pagar pendentes no período selecionado.</span></li>
                )}
                {receivables !== null && receivables > 0 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff9f0] p-3 text-[#76592e]"><CircleDollarSign className="mt-0.5 size-4 shrink-0" /><span>{formatCurrency(receivables)} em contas a receber pendentes no período selecionado.</span></li>
                )}
                {agendaHistoryError && (
                  <li className="flex gap-2 rounded-xl bg-[#fff5f2] p-3 text-[#a63d30]"><UsersRound className="mt-0.5 size-4 shrink-0" /><span>Clientes novas e recorrentes não calculados: {agendaHistoryError}</span></li>
                )}
                {!agendaLoading && !agendaError && availability.windows.length > 0 && (
                  <li className="flex gap-2 rounded-xl bg-[#fff9f0] p-3 text-[#76592e]"><Clock3 className="mt-0.5 size-4 shrink-0" /><span>Há janelas livres na agenda hoje: {availability.windows.slice(0, 3).map(([start, end]) => `${clockLabel(start)}–${clockLabel(end)}`).join(", ")}.</span></li>
                )}
                <li className="flex gap-2 rounded-xl bg-[#faf7f2] p-3 text-[#806b56]"><UsersRound className="mt-0.5 size-4 shrink-0" /><span>Clientes foram identificadas por nome completo na agenda; sem cadastro único de clientes, pode haver variações de escrita.</span></li>
              </ul>
            </OverviewSection>
          </div>

          <p className="text-center text-[11px] leading-5 text-[#927d67]">
            {periodLabel}: {formatDate(selectedRange.start)} a {formatDate(selectedRange.end)} · {selectedRows.length} lançamentos · Comparação anterior: {formatDate(previousRange.start)} a {formatDate(previousRange.end)}.
          </p>
        </>
      )}
    </div>
  );
}
