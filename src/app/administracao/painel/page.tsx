"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, LayoutDashboard, TrendingUp, TrendingDown, User, Lock, LogOut, Menu, X, CheckCircle2, Circle, Plus, Trash2, Pencil, Check, Tag, List, TowerControl, Scale, UserRoundPlus } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  brlInputToCents,
  calculateMachineEnergy,
  calculateProtocolProfitability,
  clinicBusinessDays,
  clinicLocalDateString,
  getClinicPriceForDate,
  parseBRL,
  summarizeHistoricalClientVisits,
  summarizeClinicRevenueByService,
  summarizeClinicSalesTiming,
  summarizeClinicTransactions,
  type HistoricalClientTransaction,
} from "@/lib/clinic-finance-calculations";
import OverviewDashboard from "./overview-dashboard";
import ProtocolProfitability from "./protocol-profitability";
import StaffAccessPanel from "./staff-access-panel";

type View = "agenda" | "financas-clinica" | "financas-pessoais" | "visao-geral" | "rentabilidade" | "senha" | "mensagens" | "equipe";
type ExpenseCategory = "funcionarios" | "aluguel" | "agua" | "luz" | "internet" | "compras";
type ExpenseEntry = { id: number; category: ExpenseCategory; description: string; value: number; date: string };

// ── Planilha Financeira da Clínica ───────────────────────────────
type ClinicTxType = "Receita" | "Despesa";
type ClinicTxCategory =
  | "Aluguel" | "Água" | "Luz" | "Internet"
  | "Produtos" | "Funcionária" | "Gastos diversos"
  | "Atendimentos" | "Outros";

type ClinicMachineCode = "horizontal_sunray" | "vertical_fiorini" | "shared";
type ClinicFinanceCatalogItem = {
  id: number;
  name: string;
  item_type: "service" | "product";
  machine_code: ClinicMachineCode;
  category_name: string;
  is_active: boolean;
  regulatory_status: "pending_review" | "approved" | "restricted";
  unit_cost: number | null;
};
type ClinicFinancePriceVersion = {
  id: number;
  catalog_id: number;
  amount: number;
  valid_from: string;
};
type ClinicFinanceCategory = {
  id: number;
  name: string;
  transaction_kind: "income" | "expense" | "both";
  is_active: boolean;
};
type ClinicTx = {
  id: number;
  date: string;
  description: string;
  category: ClinicTxCategory;
  type: ClinicTxType;
  value: string;
  discount?: string;
  juros?: string;
  paid?: boolean;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  transactionStatus?: "confirmed" | "canceled" | "missed" | null;
  financeCatalogId?: number | null;
  financeCategoryId?: number | null;
  priceVersionId?: number | null;
  machineCode?: ClinicMachineCode | null;
  manualPriceOverride?: boolean | null;
  priceOverrideNote?: string | null;
  unitCostSnapshot?: number | null;
  serviceQuantity?: number | null;
  profitabilitySnapshot?: Record<string, unknown> | null;
};

type SecondaryMonthlyTx = {
  id: number;
  product: string;
  amount: string;
  installmentCount: string;
  startMonth: string;
  jan25: string;
  fev25: string;
  mar25: string;
  abr25: string;
  mai25: string;
  jun25: string;
  jul25: string;
  ago25: string;
  set25: string;
  out25: string;
  nov25: string;
  dez25: string;
  jan26: string;
  fev26: string;
  mar26: string;
  abr26: string;
  mai26: string;
  jun26: string;
  jul26: string;
  ago26: string;
  set26: string;
  out26: string;
  nov26: string;
  dez26: string;
  jan27: string;
  fev27: string;
  mar27: string;
  abr27: string;
  mai27: string;
  jun27: string;
};

const TX_CATEGORIES: ClinicTxCategory[] = [
  "Aluguel", "Água", "Luz", "Internet",
  "Produtos", "Funcionária", "Gastos diversos",
  "Atendimentos", "Outros",
];

function legacyTransactionKind(category: string): ClinicFinanceCategory["transaction_kind"] {
  const normalized = category.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  if (
    ["aluguel", "agua", "luz", "internet", "funcionaria", "funcionario", "gastos diversos"].includes(normalized)
    || /\b(?:imposto|tributo|marketing|contador|vale alimentacao|energia|despesa|compra|fornecedor|material)\b/.test(normalized)
  ) return "expense";
  if (["atendimentos", "outros"].includes(normalized)) return "income";
  if (normalized === "produtos") return "both";
  return "both";
}

function categoriesForTransactionType(
  availableCategories: string[],
  type: ClinicTxType,
  financeCategories: ClinicFinanceCategory[],
) {
  const expectedKind = type === "Receita" ? "income" : "expense";
  return availableCategories.filter((name) => {
    const category = financeCategories.find((item) => item.name === name);
    const kind = category?.transaction_kind ?? legacyTransactionKind(name);
    return kind === "both" || kind === expectedKind;
  });
}

const PERSONAL_FIXED_ESSENTIALS = ["Aluguel", "Água", "Luz", "Internet", "Gás"];
const PERSONAL_FIXED_EXTRA_EXPENSES = [
  "Academia Matheus",
  "Academia Laynna",
  "Plano Celular Matheus",
  "Plano Celular Laynna",
  "Spotify Matheus",
  "Spotify Laynna",
  "Netflix",
];
const PERSONAL_FIXED_VEHICLE_EXPENSES = ["Seguro Carro", "Seguro Moto"];

// Linhas pré-criadas para cada mês novo
function defaultRowsData(month: string) {
  const d = (desc: string, cat: ClinicTxCategory, type: ClinicTxType, idx: number) => ({
    month,
    date: `${month}-01`,
    description: desc,
    category: cat,
    type,
    value: "",
    discount: "",
    row_order: idx,
  });
  return [
    d("", "Aluguel", "Despesa", 0),
    d("", "Água", "Despesa", 1),
    d("", "Luz", "Despesa", 2),
    d("", "Internet", "Despesa", 3),
    d("", "Produtos", "Despesa", 4),
    d("", "Produtos", "Despesa", 5),
    d("", "Funcionária", "Despesa", 6),
    d("", "Funcionária", "Despesa", 7),
    d("", "Gastos diversos", "Despesa", 8),
    d("", "Gastos diversos", "Despesa", 9),
    d("", "Gastos diversos", "Despesa", 10),
    d("", "Atendimentos", "Receita", 11),
    d("", "Atendimentos", "Receita", 12),
    d("", "Produtos", "Receita", 13),
    d("", "Outros", "Receita", 14),
  ];
}

function fmtBRL(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatWeekday(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsedDate = new Date(`${date}T12:00:00`);
  if (!Number.isFinite(parsedDate.getTime())) return "";
  return parsedDate.toLocaleDateString("pt-BR", { weekday: "long" });
}

// Formata valor numérico como string de exibição "1.234,56"
function fmtInput(v: string): string {
  if (!v) return "";
  const n = parseBRL(v);
  if (n === 0 && v !== "0" && v !== "0,00") return v;
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Extrai valor bruto do campo ao digitar (mantém apenas dígitos e vírgula)
function sanitizeCurrencyInput(raw: string): string {
  // Aceita dígitos, ponto e vírgula, e normaliza para vírgula decimal.
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return "";
  const normalized = cleaned.replace(/\./g, ",");
  const [intPart, ...decParts] = normalized.split(",");
  if (decParts.length === 0) return intPart;
  const decimals = decParts.join("").slice(0, 2);
  return `${intPart},${decimals}`;
}

function toAccountingInput(v: string): string {
  if (!v || !v.trim()) return "";
  const raw = v.trim().replace(/\s/g, "");
  const normalized = raw.replace(/[^\d.,]/g, "");
  if (!normalized) return "";

  // Sem separador decimal: aplica regra de entrada rápida.
  // - até 3 dígitos: valor inteiro (90 -> 90,00)
  // - 4+ dígitos terminando em 00: valor inteiro (1000 -> 1.000,00)
  // - demais casos 4+ dígitos: centavos (8763 -> 87,63)
  const hasDecimalSeparator = normalized.includes(",") || normalized.includes(".");
  if (!hasDecimalSeparator) {
    const digits = normalized.replace(/\D/g, "");
    if (!digits) return "";

    const asNumber = Number(digits);
    if (Number.isNaN(asNumber) || asNumber < 0) return "";

    const shouldUseInteger = digits.length <= 3 || digits.endsWith("00");
    const value = shouldUseInteger ? asNumber : asNumber / 100;
    return value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  return parseBRL(normalized).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function centsToBrlInput(cents: number): string {
  return toAccountingInput((Math.max(0, cents) / 100).toFixed(2));
}

function splitCents(totalCents: number, parts: number): number[] {
  if (parts <= 0 || totalCents <= 0) return [];
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - (base * parts);
  return Array.from({ length: parts }, (_, idx) => base + (idx < remainder ? 1 : 0));
}

function mapLegacyExpenseCategoryToClinicCategory(category: ExpenseCategory): ClinicTxCategory {
  switch (category) {
    case "aluguel":
      return "Aluguel";
    case "agua":
      return "Água";
    case "luz":
      return "Luz";
    case "internet":
      return "Internet";
    case "funcionarios":
      return "Funcionária";
    default:
      return "Gastos diversos";
  }
}

type Protocol = { name: string; value: string };

function isMissingFinanceMigrationObject(error: { code?: string } | null | undefined) {
  return ["42P01", "42703", "PGRST204", "PGRST205"].includes(error?.code ?? "");
}

function ClinicFinanceView({ panelTitle = "Finanças da Clínica", mode = "clinic" }: { panelTitle?: string; mode?: "clinic" | "personal" } = {}) {
  const [today] = useState(() => new Date());
  const isPersonal = mode === "personal";
  const [month, setMonth] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`);
  const calendarCurrentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const { events: clinicAgendaEvents } = useGoogleEvents(month, !isPersonal);
  const {
    events: historicalAgendaEvents,
    error: historicalAgendaError,
    loading: historicalAgendaLoading,
  } = useGoogleEvents(calendarCurrentMonthKey, !isPersonal, "all");
  const monthLabel = new Date(`${month}-15`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const [rows, setRows] = useState<ClinicTx[]>([]);
  const [historicalClientTransactions, setHistoricalClientTransactions] = useState<Array<HistoricalClientTransaction & { id: number }>>([]);
  const [historicalTransactionsLoading, setHistoricalTransactionsLoading] = useState(false);
  const [historicalTransactionsError, setHistoricalTransactionsError] = useState<string | null>(null);
  const [previousMonthRows, setPreviousMonthRows] = useState<ClinicTx[]>([]);
  const [previousMonthError, setPreviousMonthError] = useState<string | null>(null);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [loadedPersonalRowsMonth, setLoadedPersonalRowsMonth] = useState<string | null>(null);
  const [hasJurosColumn, setHasJurosColumn] = useState(false);
  const [hasProfitabilitySchema, setHasProfitabilitySchema] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [pendingRowIds, setPendingRowIds] = useState<number[]>([]);
  const [deletingRowIds, setDeletingRowIds] = useState<number[]>([]);
  const deletingRowsRef = useRef(new Set<number>());
  const [openSuggestId, setOpenSuggestId] = useState<number | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [financeCategories, setFinanceCategories] = useState<ClinicFinanceCategory[]>([]);
  const [financeCatalog, setFinanceCatalog] = useState<ClinicFinanceCatalogItem[]>([]);
  const [financePriceVersions, setFinancePriceVersions] = useState<ClinicFinancePriceVersion[]>([]);
  const [hasFinanceCatalogSchema, setHasFinanceCatalogSchema] = useState(false);
  const [monthlyGoalsByMonth, setMonthlyGoalsByMonth] = useState<Record<string, number>>({});
  const [goalInputs, setGoalInputs] = useState({ monthly: "20.000,00" });
  const [savingGoals, setSavingGoals] = useState(false);
  const [loadingGoals, setLoadingGoals] = useState(true);
  const [goalSaveMessage, setGoalSaveMessage] = useState("");
  const [salesHistoryRows, setSalesHistoryRows] = useState<Array<ClinicTx & { month: string }>>([]);
  const [salesHistoryLoading, setSalesHistoryLoading] = useState(false);
  const [salesHistoryError, setSalesHistoryError] = useState<string | null>(null);
  const [showNewTransactionModal, setShowNewTransactionModal] = useState(false);
  const [showNewTransactionDiscount, setShowNewTransactionDiscount] = useState(true);
  const [showNewTransactionJuros, setShowNewTransactionJuros] = useState(true);
  const [otherTransactionDescription, setOtherTransactionDescription] = useState("");
  const [newTransaction, setNewTransaction] = useState({
    date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
    type: "Receita" as ClinicTxType,
    description: "",
    category: "Atendimentos" as ClinicTxCategory,
    value: "",
    discount: "",
    juros: "",
    paymentStatus: "pending",
    catalogId: "",
    quantity: "1",
  });
  const [showDescriptionOptions, setShowDescriptionOptions] = useState(false);
  const [hasPaymentStatusColumn, setHasPaymentStatusColumn] = useState(false);
  const [showFinanceCatalogModal, setShowFinanceCatalogModal] = useState(false);
  const [newCatalogItem, setNewCatalogItem] = useState({
    name: "",
    itemType: "service" as "service" | "product",
    machineCode: "horizontal_sunray" as ClinicMachineCode,
    categoryName: "Atendimentos",
    price: "",
    validFrom: `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
  });
  const [newCatalogPrices, setNewCatalogPrices] = useState<Record<number, string>>({});
  const [newCatalogPriceDates, setNewCatalogPriceDates] = useState<Record<number, string>>({});
  const [newCatalogCosts, setNewCatalogCosts] = useState<Record<number, string>>({});
  const [showCatModal, setShowCatModal] = useState(false);
  const [newCat, setNewCat] = useState("");
  const [editingCatIdx, setEditingCatIdx] = useState<number | null>(null);
  const [editingCatValue, setEditingCatValue] = useState("");
  const [protocols, setProtocols] = useState<Protocol[]>([]);
  const [showProtocolModal, setShowProtocolModal] = useState(false);
  const [newProtocol, setNewProtocol] = useState({ name: "", value: "" });
  const [editingProtoIdx, setEditingProtoIdx] = useState<number | null>(null);
  const [editingProtoVal, setEditingProtoVal] = useState({ name: "", value: "" });
  const [personalSecondaryRows, setPersonalSecondaryRows] = useState<SecondaryMonthlyTx[]>([]);
  const [secondaryEditId, setSecondaryEditId] = useState<number | null>(null);
  const [secondaryPendingRowIds, setSecondaryPendingRowIds] = useState<number[]>([]);
  const [personalTertiaryRows, setPersonalTertiaryRows] = useState<SecondaryMonthlyTx[]>([]);
  const [tertiaryEditId, setTertiaryEditId] = useState<number | null>(null);
  const [tertiaryPendingRowIds, setTertiaryPendingRowIds] = useState<number[]>([]);
  const [nonEssentialRows, setNonEssentialRows] = useState<ClinicTx[]>([]);
  const [nonEssentialEditId, setNonEssentialEditId] = useState<number | null>(null);
  const [nonEssentialPendingRowIds, setNonEssentialPendingRowIds] = useState<number[]>([]);
  const [extraExpenseRows, setExtraExpenseRows] = useState<ClinicTx[]>([]);
  const [loadedPersonalExtrasMonth, setLoadedPersonalExtrasMonth] = useState<string | null>(null);
  const [vehicleExpenseRows, setVehicleExpenseRows] = useState<ClinicTx[]>([]);
  const [loadedPersonalVehicleMonth, setLoadedPersonalVehicleMonth] = useState<string | null>(null);
  const [mealExpenseRows, setMealExpenseRows] = useState<ClinicTx[]>([]);
  const [loadedPersonalMealsMonth, setLoadedPersonalMealsMonth] = useState<string | null>(null);
  const secondaryMonthKeys = ["jan25", "fev25", "mar25", "abr25", "mai25", "jun25", "jul25", "ago25", "set25", "out25", "nov25", "dez25", "jan26", "fev26", "mar26", "abr26", "mai26", "jun26", "jul26", "ago26", "set26", "out26", "nov26", "dez26", "jan27", "fev27", "mar27", "abr27", "mai27", "jun27"] as const;
  const secondaryMonthLabels: Record<(typeof secondaryMonthKeys)[number], string> = {
    jan25: "JAN/25",
    fev25: "FEV/25",
    mar25: "MAR/25",
    abr25: "ABR/25",
    mai25: "MAI/25",
    jun25: "JUN/25",
    jul25: "JUL/25",
    ago25: "AGO/25",
    set25: "SET/25",
    out25: "OUT/25",
    nov25: "NOV/25",
    dez25: "DEZ/25",
    jan26: "JAN/26",
    fev26: "FEV/26",
    mar26: "MAR/26",
    abr26: "ABR/26",
    mai26: "MAI/26",
    jun26: "JUN/26",
    jul26: "JUL/26",
    ago26: "AGO/26",
    set26: "SET/26",
    out26: "OUT/26",
    nov26: "NOV/26",
    dez26: "DEZ/26",
    jan27: "JAN/27",
    fev27: "FEV/27",
    mar27: "MAR/27",
    abr27: "ABR/27",
    mai27: "MAI/27",
    jun27: "JUN/27",
  };

  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const buildMonthlyFinancialPdfHtml = () => {
    const reportMonthLabel = new Date(`${month}-15`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    const rowsToExport = rows;

    const reportLines = rowsToExport.length
      ? rowsToExport
          .map((row) => {
            const liquidValue = Math.max(0, parseBRL(row.value) - parseBRL(row.discount ?? "") + parseBRL(row.juros ?? ""));
            const dateLabel = row.date ? new Date(`${row.date}T00:00:00`).toLocaleDateString("pt-BR") : "—";
            const paymentStatusLabel: Record<string, string> = {
              pending: "Pendente",
              paid: "Pago",
              partial: "Parcial",
              overdue: "Atrasado",
            };
            const transactionStatusLabel: Record<string, string> = {
              confirmed: "Confirmado",
              canceled: "Cancelado",
              missed: "Ausência",
            };
            return `
              <tr>
                <td>${dateLabel}</td>
                <td>${escapeHtml(row.description || "—")}</td>
                <td>${escapeHtml(row.category || "—")}</td>
                <td>${row.type}</td>
                <td>${fmtBRL(parseBRL(row.value))}</td>
                <td>${row.discount && parseBRL(row.discount) > 0 ? fmtBRL(parseBRL(row.discount)) : "—"}</td>
                <td>${row.juros && parseBRL(row.juros) > 0 ? fmtBRL(parseBRL(row.juros)) : "—"}</td>
                <td>${fmtBRL(liquidValue)}</td>
                <td>${escapeHtml(row.paymentMethod || "Não informado")}</td>
                <td>${escapeHtml(row.paymentStatus ? paymentStatusLabel[row.paymentStatus] || row.paymentStatus : "Não informado")}</td>
                <td>${escapeHtml(row.transactionStatus ? transactionStatusLabel[row.transactionStatus] || row.transactionStatus : "Não informado")}</td>
              </tr>
            `;
          })
          .join("")
      : '<tr><td colspan="11" class="empty">Nenhum lançamento encontrado para este mês.</td></tr>';

    return `
      <!doctype html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8" />
          <title>Bronze Up - Resumo Financeiro</title>
          <style>
            :root { color-scheme: light; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              font-family: Arial, Helvetica, sans-serif;
              background: #fff;
              color: #2d2016;
              padding: 32px;
            }
            .header {
              border-bottom: 2px solid #d6ae63;
              padding-bottom: 18px;
              margin-bottom: 20px;
            }
            h1 {
              margin: 0 0 8px;
              font-size: 30px;
              color: #38291f;
            }
            .subtitle {
              margin: 0;
              font-size: 16px;
              color: #7f6a51;
            }
            .summary {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 12px;
              margin: 24px 0;
            }
            .card {
              border: 1px solid #e8d9be;
              border-radius: 16px;
              padding: 16px 12px;
              background: #fdf8f0;
            }
            .card span {
              display: block;
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.1em;
              font-weight: 700;
              color: #b7802c;
              margin-bottom: 8px;
            }
            .card strong {
              font-size: 20px;
              overflow-wrap: anywhere;
            }
            .card small {
              display: block;
              margin-top: 6px;
              color: #7f6a51;
              font-size: 10px;
            }
            .positive { color: #16a34a; }
            .negative { color: #dc2626; }
            table {
              width: 100%;
              border-collapse: collapse;
              border: 1px solid #e8d9be;
              font-size: 12px;
            }
            th, td {
              border: 1px solid #e8d9be;
              padding: 10px 8px;
              text-align: left;
              vertical-align: top;
            }
            th {
              background: #7b3a1a;
              color: white;
              text-transform: uppercase;
              letter-spacing: 0.14em;
            }
            .empty {
              text-align: center;
              color: #7f6a51;
              padding: 18px;
            }
            @media screen and (max-width: 760px) {
              body { padding: 18px; }
              .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
              table { font-size: 10px; }
              th, td { padding: 6px 5px; }
            }
            @media print {
              body { padding: 0; }
              .summary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
              thead { display: table-header-group; }
              tr { break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Bronze Up</h1>
            <p class="subtitle">Resumo financeiro · ${reportMonthLabel}</p>
          </div>

          <div class="summary">
            <div class="card">
              <span>Faturamento do mês</span>
              <strong class="positive">${fmtBRL(receitas)}</strong>
            </div>
            <div class="card">
              <span>Despesas do mês</span>
              <strong class="negative">${fmtBRL(despesas)}</strong>
            </div>
            <div class="card">
              <span>Saldo financeiro</span>
              <strong class="${saldo >= 0 ? "positive" : "negative"}">${fmtBRL(saldo)}</strong>
            </div>
            <div class="card">
              <span>Ticket médio por venda</span>
              <strong>${averageTicket === null ? "Não calculado" : fmtBRL(averageTicket)}</strong>
              <small>${revenueRows.length} lançamento(s) de receita</small>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Descrição</th>
                <th>Categoria</th>
                <th>Tipo</th>
                <th>Valor</th>
                <th>Desconto</th>
                <th>Acréscimo</th>
                <th>Líquido</th>
                <th>Forma de pagamento</th>
                <th>Pagamento</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              ${reportLines}
            </tbody>
          </table>
        </body>
      </html>
    `;
  };

  const handleExportMonthlyPdf = () => {
    if (typeof window === "undefined") return;

    const printWindow = window.open("", "_blank", "width=1200,height=900");
    if (!printWindow) {
      alert("Permita pop-ups para exportar o relatório em PDF.");
      return;
    }

    printWindow.document.write(buildMonthlyFinancialPdfHtml());
    printWindow.document.close();
    printWindow.focus();

    printWindow.onload = () => {
      printWindow.print();
      setTimeout(() => {
        try {
          printWindow.close();
        } catch {
          // noop
        }
      }, 1500);
    };
  };

  const supabase = useRef(createSupabaseBrowserClient()).current;

  function readPersonalRowsByMonth(): Record<string, ClinicTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalClinicRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, ClinicTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalProtocols(): Protocol[] {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem(personalClinicProtocolsKey);
      return raw ? (JSON.parse(raw) as Protocol[]) : [];
    } catch {
      return [];
    }
  }

  function readPersonalCategories(): string[] {
    if (typeof window === "undefined") return TX_CATEGORIES;
    try {
      const raw = window.localStorage.getItem(personalClinicCategoriesKey);
      return raw ? (JSON.parse(raw) as string[]) : TX_CATEGORIES;
    } catch {
      return TX_CATEGORIES;
    }
  }

  function readPersonalSecondaryRowsByMonth(): Record<string, SecondaryMonthlyTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalSecondaryRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, SecondaryMonthlyTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalTertiaryRowsByMonth(): Record<string, SecondaryMonthlyTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalTertiaryRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, SecondaryMonthlyTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalNonEssentialRowsByMonth(): Record<string, ClinicTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalNonEssentialRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, ClinicTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalVehicleExpenseRowsByMonth(): Record<string, ClinicTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalVehicleExpenseRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, ClinicTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalMealExpenseRowsByMonth(): Record<string, ClinicTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalMealExpenseRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, ClinicTx[]>) : {};
    } catch {
      return {};
    }
  }

  function readPersonalExtraExpenseRowsByMonth(): Record<string, ClinicTx[]> {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(personalExtraExpenseRowsByMonthKey);
      return raw ? (JSON.parse(raw) as Record<string, ClinicTx[]>) : {};
    } catch {
      return {};
    }
  }

  function normalizeSecondaryRows(rows: Array<SecondaryMonthlyTx | ClinicTx>): SecondaryMonthlyTx[] {
    return rows.map((row) => {
      if ("product" in row) {
        return {
          ...row,
          amount: toAccountingInput(row.amount ?? ""),
          installmentCount: row.installmentCount ?? "",
          startMonth: row.startMonth ?? "",
          ...Object.fromEntries(secondaryMonthKeys.map((monthKey) => [monthKey, toAccountingInput(row[monthKey] ?? "")])) as Pick<SecondaryMonthlyTx, (typeof secondaryMonthKeys)[number]>,
        };
      }

      return {
        id: row.id,
        product: row.description ?? "",
        amount: toAccountingInput(row.value ?? ""),
        installmentCount: "",
        startMonth: "",
        ...Object.fromEntries(secondaryMonthKeys.map((monthKey) => [monthKey, monthKey === "jun26" ? toAccountingInput(row.value ?? "") : ""])) as Pick<SecondaryMonthlyTx, (typeof secondaryMonthKeys)[number]>,
      };
    });
  }

  function migrateLegacyPersonalExpenses(rowsByMonth: Record<string, ClinicTx[]>) {
    if (Object.keys(rowsByMonth).length > 0) {
      return { rowsByMonth, migrated: false };
    }

    const legacyRows = readStorage<ExpenseEntry>(personalExpensesStorageKey);
    if (legacyRows.length === 0) {
      return { rowsByMonth, migrated: false };
    }

    const migratedRowsByMonth: Record<string, ClinicTx[]> = { ...rowsByMonth };
    legacyRows.forEach((entry, index) => {
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.date);
      const monthKey = validDate ? entry.date.slice(0, 7) : month;
      const row: ClinicTx = {
        id: Date.now() + index,
        date: validDate ? entry.date : `${monthKey}-01`,
        description: entry.description,
        category: mapLegacyExpenseCategoryToClinicCategory(entry.category),
        type: "Despesa",
        value: toAccountingInput(String(entry.value ?? "")),
        discount: "",
        juros: "",
      };

      const list = migratedRowsByMonth[monthKey] ?? [];
      migratedRowsByMonth[monthKey] = [...list, row];
    });

    return { rowsByMonth: migratedRowsByMonth, migrated: true };
  }

  // Fecha o dropdown de sugestões ao clicar fora.
  useEffect(() => {
    if (openSuggestId === null) return;
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-desc-combobox='true']")) return;
      setOpenSuggestId(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [openSuggestId]);

  useEffect(() => {
    async function load() {
      if (isPersonal) {
        setHasJurosColumn(true);
        setCategories(readPersonalCategories());
        setProtocols(readPersonalProtocols());
        const storedRowsByMonth = readPersonalRowsByMonth();
        const { rowsByMonth, migrated } = migrateLegacyPersonalExpenses(storedRowsByMonth);
        if (migrated && typeof window !== "undefined") {
          window.localStorage.setItem(personalClinicRowsByMonthKey, JSON.stringify(rowsByMonth));
        }
        const storedMonthRows = rowsByMonth[month] ?? [];
        const existingExpenseNames = new Set(storedMonthRows
          .filter((row) => row.type === "Despesa")
          .map((row) => row.description.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
        const missingFixedExpenses = PERSONAL_FIXED_ESSENTIALS
          .filter((description) => !existingExpenseNames.has(description.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")))
          .map((description, index): ClinicTx => ({
            id: Date.now() + index,
            date: `${month}-01`,
            description,
            category: "Gastos diversos",
            type: "Despesa",
            value: "",
            discount: "",
            juros: "",
            paid: false,
          }));
        const monthRows = [...storedMonthRows, ...missingFixedExpenses];
        const nonEssentialRowsByMonth = readPersonalNonEssentialRowsByMonth();
        const monthNonEssentialRows = nonEssentialRowsByMonth[month] ?? [];
        const vehicleExpenseRowsByMonth = readPersonalVehicleExpenseRowsByMonth();
        const storedMonthVehicleExpenseRows = vehicleExpenseRowsByMonth[month] ?? [];
        const existingVehicleExpenseNames = new Set(storedMonthVehicleExpenseRows
          .map((row) => row.description.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
        const missingVehicleExpenses = PERSONAL_FIXED_VEHICLE_EXPENSES
          .filter((description) => !existingVehicleExpenseNames.has(description.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")))
          .map((description, index): ClinicTx => ({
            id: Date.now() + 500 + index,
            date: `${month}-01`,
            description,
            category: "Gastos diversos",
            type: "Despesa",
            value: "",
            discount: "",
            juros: "",
            paid: false,
          }));
        const monthVehicleExpenseRows = [...storedMonthVehicleExpenseRows, ...missingVehicleExpenses];
        const mealExpenseRowsByMonth = readPersonalMealExpenseRowsByMonth();
        const monthMealExpenseRows = mealExpenseRowsByMonth[month] ?? [];
        const extraExpenseRowsByMonth = readPersonalExtraExpenseRowsByMonth();
        const storedMonthExtraExpenseRows = extraExpenseRowsByMonth[month] ?? [];
        const existingExtraExpenseNames = new Set(storedMonthExtraExpenseRows
          .map((row) => row.description.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")));
        const missingExtraExpenses = PERSONAL_FIXED_EXTRA_EXPENSES
          .filter((description) => !existingExtraExpenseNames.has(description.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "")))
          .map((description, index): ClinicTx => ({
            id: Date.now() + 100 + index,
            date: `${month}-01`,
            description,
            category: "Gastos diversos",
            type: "Despesa",
            value: "",
            discount: "",
            juros: "",
            paid: false,
          }));
        const monthExtraExpenseRows = [...storedMonthExtraExpenseRows, ...missingExtraExpenses];
        const secondaryRowsByMonth = readPersonalSecondaryRowsByMonth();
        const monthSecondaryRows = secondaryRowsByMonth[month] ?? [];
        const tertiaryRowsByMonth = readPersonalTertiaryRowsByMonth();
        const monthTertiaryRows = tertiaryRowsByMonth[month] ?? [];
        setRows(monthRows.map((r) => ({
          ...r,
          value: toAccountingInput(r.value),
          discount: toAccountingInput(r.discount ?? ""),
          juros: toAccountingInput(r.juros ?? ""),
        })));
        setLoadedPersonalRowsMonth(month);
        setNonEssentialRows(monthNonEssentialRows.map((r) => ({
          ...r,
          type: "Despesa" as const,
          value: toAccountingInput(r.value),
          discount: toAccountingInput(r.discount ?? ""),
          juros: toAccountingInput(r.juros ?? ""),
        })));
        setVehicleExpenseRows(monthVehicleExpenseRows.map((r) => ({
          ...r,
          type: "Despesa" as const,
          value: toAccountingInput(r.value),
        })));
        setLoadedPersonalVehicleMonth(month);
        setMealExpenseRows(monthMealExpenseRows.map((r) => ({
          ...r,
          type: "Despesa" as const,
          value: toAccountingInput(r.value),
        })));
        setLoadedPersonalMealsMonth(month);
        setExtraExpenseRows(monthExtraExpenseRows.map((r) => ({
          ...r,
          type: "Despesa" as const,
          value: toAccountingInput(r.value),
        })));
        setLoadedPersonalExtrasMonth(month);
        setPersonalSecondaryRows(normalizeSecondaryRows(monthSecondaryRows as Array<SecondaryMonthlyTx | ClinicTx>));
        setPersonalTertiaryRows(normalizeSecondaryRows(monthTertiaryRows as Array<SecondaryMonthlyTx | ClinicTx>));
        return;
      }

      setFinanceError(null);
      setHasFinanceCatalogSchema(false);
      setHasPaymentStatusColumn(false);
      setHasProfitabilitySchema(false);
      const { error: jurosProbeError } = await supabase
        .from("clinic_transactions")
        .select("juros")
        .limit(1);
      setHasJurosColumn(!jurosProbeError);
      if (jurosProbeError && !isMissingFinanceMigrationObject(jurosProbeError)) {
        setFinanceError(`Não foi possível verificar a coluna de acréscimos: ${jurosProbeError.message}`);
      }

      const { error: paymentStatusProbeError } = await supabase
        .from("clinic_transactions")
        .select("payment_status")
        .limit(1);
      setHasPaymentStatusColumn(!paymentStatusProbeError);
      if (paymentStatusProbeError && !isMissingFinanceMigrationObject(paymentStatusProbeError)) {
        setFinanceError(`Não foi possível verificar as situações de pagamento: ${paymentStatusProbeError.message}`);
      }
      const { error: profitabilityProbeError } = await supabase
        .from("clinic_transactions")
        .select("service_quantity, profitability_snapshot")
        .limit(1);
      setHasProfitabilitySchema(!profitabilityProbeError);
      if (profitabilityProbeError && !isMissingFinanceMigrationObject(profitabilityProbeError)) {
        setFinanceError(`Não foi possível verificar o histórico de rentabilidade: ${profitabilityProbeError.message}`);
      }

      // Carrega transações do mês
      const { data: txData, error: txError } = await supabase
        .from("clinic_transactions")
        .select("*")
        .eq("month", month)
        .order("row_order");

      if (txError) {
        setRows([]);
        setFinanceError(`Não foi possível carregar os lançamentos de ${monthLabel}: ${txError.message}`);
        return;
      }

      const [year, monthNumber] = month.split("-").map(Number);
      const previousMonth = new Date(year, monthNumber - 2, 1);
      const previousMonthKey = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, "0")}`;
      const { data: previousData, error: previousError } = await supabase
        .from("clinic_transactions")
        .select("*")
        .eq("month", previousMonthKey)
        .order("row_order");
      if (previousError) {
        setPreviousMonthRows([]);
        setPreviousMonthError(previousError.message);
      } else {
        setPreviousMonthRows((previousData ?? []).map((r) => ({
          id: r.id as number,
          date: r.date as string,
          description: r.description as string,
          category: r.category as ClinicTxCategory,
          type: r.type as ClinicTxType,
          value: toAccountingInput(String(r.value ?? "")),
          discount: toAccountingInput(String(r.discount ?? "")),
          juros: toAccountingInput(String(r.juros ?? "")),
          transactionStatus: (r.transaction_status as ClinicTx["transactionStatus"]) ?? null,
        })));
        setPreviousMonthError(null);
      }

      if (txData && txData.length > 0) {
        setRows(txData.map((r) => ({
          id: r.id as number,
          date: r.date as string,
          description: r.description as string,
          category: r.category as ClinicTxCategory,
          type: r.type as ClinicTxType,
          value: toAccountingInput(r.value as string),
          discount: toAccountingInput((r.discount as string) || ""),
          juros: toAccountingInput((r as { juros?: string }).juros ?? ""),
          paymentStatus: (r as { payment_status?: string }).payment_status,
          paymentMethod: (r as { payment_method?: string }).payment_method ?? null,
          transactionStatus: (r as { transaction_status?: ClinicTx["transactionStatus"] }).transaction_status ?? null,
          paid: (r as { payment_status?: string }).payment_status === "paid"
            ? true
            : (r as { payment_status?: string }).payment_status === "pending" ? false : undefined,
          financeCatalogId: (r as { finance_catalog_id?: number }).finance_catalog_id ?? null,
          financeCategoryId: (r as { finance_category_id?: number }).finance_category_id ?? null,
          priceVersionId: (r as { price_version_id?: number }).price_version_id ?? null,
          machineCode: (r as { machine_code?: ClinicMachineCode }).machine_code ?? null,
          manualPriceOverride: (r as { manual_price_override?: boolean }).manual_price_override,
          priceOverrideNote: (r as { price_override_note?: string }).price_override_note ?? null,
          unitCostSnapshot: (r as { unit_cost_snapshot?: number }).unit_cost_snapshot ?? null,
          serviceQuantity: (r as { service_quantity?: number }).service_quantity ?? 1,
          profitabilitySnapshot: (r as { profitability_snapshot?: Record<string, unknown> }).profitability_snapshot ?? null,
        })));
      } else {
        // Mês novo: insere linhas padrão
        const defaults = defaultRowsData(month);
        const { data: inserted, error: insertError } = await supabase
          .from("clinic_transactions")
          .insert(defaults)
          .select();
        if (insertError) {
          setRows([]);
          setFinanceError(`Não foi possível preparar os lançamentos de ${monthLabel}: ${insertError.message}`);
          return;
        }
        if (inserted?.length) {
          setRows(inserted.map((r) => ({
            id: r.id as number,
            date: r.date as string,
            description: r.description as string,
            category: r.category as ClinicTxCategory,
            type: r.type as ClinicTxType,
            value: toAccountingInput(r.value as string),
            discount: toAccountingInput((r.discount as string) || ""),
            juros: toAccountingInput((r as { juros?: string }).juros ?? ""),
            paymentStatus: (r as { payment_status?: string }).payment_status,
            paymentMethod: (r as { payment_method?: string }).payment_method ?? null,
            transactionStatus: (r as { transaction_status?: ClinicTx["transactionStatus"] }).transaction_status ?? null,
            paid: (r as { payment_status?: string }).payment_status === "paid"
              ? true
              : (r as { payment_status?: string }).payment_status === "pending" ? false : undefined,
            financeCatalogId: (r as { finance_catalog_id?: number }).finance_catalog_id ?? null,
            financeCategoryId: (r as { finance_category_id?: number }).finance_category_id ?? null,
            priceVersionId: (r as { price_version_id?: number }).price_version_id ?? null,
            machineCode: (r as { machine_code?: ClinicMachineCode }).machine_code ?? null,
            manualPriceOverride: (r as { manual_price_override?: boolean }).manual_price_override,
            priceOverrideNote: (r as { price_override_note?: string }).price_override_note ?? null,
            unitCostSnapshot: (r as { unit_cost_snapshot?: number }).unit_cost_snapshot ?? null,
            serviceQuantity: (r as { service_quantity?: number }).service_quantity ?? 1,
            profitabilitySnapshot: (r as { profitability_snapshot?: Record<string, unknown> }).profitability_snapshot ?? null,
          })));
        } else {
          setRows([]);
          setFinanceError(`Não foi possível preparar os lançamentos de ${monthLabel}. O banco não retornou as linhas criadas.`);
          return;
        }
      }

      // Carrega categorias
      const { data: catData, error: legacyCategoriesError } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order");
      if (catData) setCategories(catData.map((c) => c.name as string));
      if (legacyCategoriesError) {
        setFinanceError(`Não foi possível carregar as categorias legadas: ${legacyCategoriesError.message}`);
      }

      const { data: financeCategoryData, error: financeCategoryError } = await supabase
        .from("clinic_finance_categories")
        .select("id, name, transaction_kind, is_active")
        .order("sort_order");
      if (financeCategoryError && !isMissingFinanceMigrationObject(financeCategoryError)) {
        setFinanceError(`Não foi possível carregar as categorias financeiras: ${financeCategoryError.message}`);
      } else if (financeCategoryData) {
        setFinanceCategories(financeCategoryData as ClinicFinanceCategory[]);
        setCategories(financeCategoryData.map((category) => category.name));
      } else {
        setFinanceCategories([]);
      }

      const { data: catalogData, error: catalogError } = await supabase
        .from("clinic_finance_catalog")
        .select("id, name, item_type, machine_code, category_name, is_active, regulatory_status, unit_cost")
        .order("name");
      if (catalogError && !isMissingFinanceMigrationObject(catalogError)) {
        setFinanceError(`Não foi possível carregar o cadastro de serviços e produtos: ${catalogError.message}`);
      } else if (catalogData) {
        setFinanceCatalog(catalogData as ClinicFinanceCatalogItem[]);
        setHasFinanceCatalogSchema(true);
        const { data: priceData, error: priceError } = await supabase
          .from("clinic_finance_price_versions")
          .select("id, catalog_id, amount, valid_from")
          .order("valid_from");
        if (priceError) {
          setFinanceError(`Não foi possível carregar as versões de preços: ${priceError.message}`);
        } else {
          setFinancePriceVersions((priceData ?? []) as ClinicFinancePriceVersion[]);
        }
      } else {
        setFinanceCatalog([]);
        setFinancePriceVersions([]);
      }

      // Carrega protocolos
      const { data: protoData, error: protocolsError } = await supabase
        .from("protocols")
        .select("*")
        .order("sort_order");
      if (protoData) setProtocols(protoData.map((p) => ({ name: p.name as string, value: p.value as string })));
      if (protocolsError) {
        setFinanceError(`Não foi possível carregar os protocolos antigos: ${protocolsError.message}`);
      }
    }
    load();
  }, [isPersonal, month, monthLabel, supabase]);

  useEffect(() => {
    let active = true;
    async function loadSalesHistory() {
      if (isPersonal) {
        setSalesHistoryRows([]);
        setSalesHistoryLoading(false);
        setSalesHistoryError(null);
        return;
      }

      setSalesHistoryLoading(true);
      setSalesHistoryError(null);
      const pageSize = 1000;
      const history: Array<ClinicTx & { month: string }> = [];
      for (let offset = 0; active; offset += pageSize) {
        const { data, error } = await supabase
          .from("clinic_transactions")
          .select("*")
          .order("date")
          .order("id")
          .range(offset, offset + pageSize - 1);
        if (error) {
          if (active) {
            setSalesHistoryRows([]);
            setSalesHistoryError(`Não foi possível carregar o histórico de vendas: ${error.message}`);
            setSalesHistoryLoading(false);
          }
          return;
        }

        const pageRows = data ?? [];
        history.push(...pageRows.map((row) => ({
          id: row.id,
          month: row.month,
          date: row.date,
          description: row.description,
          category: row.category as ClinicTxCategory,
          type: row.type as ClinicTxType,
          value: toAccountingInput(String(row.value ?? "")),
          discount: toAccountingInput(String(row.discount ?? "")),
          juros: toAccountingInput(String(row.juros ?? "")),
          transactionStatus: (row.transaction_status as ClinicTx["transactionStatus"]) ?? null,
        })));
        if (pageRows.length < pageSize) break;
      }

      if (active) {
        setSalesHistoryRows(history);
        setSalesHistoryLoading(false);
      }
    }

    void loadSalesHistory();
    return () => { active = false; };
  }, [isPersonal, supabase]);

  useEffect(() => {
    let active = true;
    async function loadHistoricalTransactions() {
      if (isPersonal) {
        setHistoricalClientTransactions([]);
        setHistoricalTransactionsLoading(false);
        setHistoricalTransactionsError(null);
        return;
      }

      setHistoricalTransactionsLoading(true);
      setHistoricalTransactionsError(null);
      const pageSize = 1000;
      const historicalRows: Array<HistoricalClientTransaction & { id: number }> = [];
      for (let offset = 0; active; offset += pageSize) {
        const { data, error } = await supabase
          .from("clinic_transactions")
          .select("*")
          .lt("month", calendarCurrentMonthKey)
          .order("id")
          .range(offset, offset + pageSize - 1);
        if (error) {
          if (active) {
            setHistoricalClientTransactions([]);
            setHistoricalTransactionsError(`Não foi possível carregar os lançamentos históricos: ${error.message}`);
          }
          break;
        }

        const pageRows = data ?? [];
        historicalRows.push(...pageRows.flatMap((row): Array<HistoricalClientTransaction & { id: number }> => {
          if (typeof row.date !== "string" || typeof row.description !== "string") return [];
          const status = (row as { transaction_status?: string | null }).transaction_status;
          return [{
            id: row.id as number,
            date: row.date,
            description: row.description,
            type: row.type as ClinicTxType,
            value: row.value as string | number | null,
            discount: row.discount as string | number | null,
            juros: (row as { juros?: string | number | null }).juros,
            transactionStatus: status === "canceled" || status === "missed" ? status : "confirmed",
          }];
        }));
        if (pageRows.length < pageSize) break;
      }

      if (active) {
        setHistoricalClientTransactions(historicalRows);
        setHistoricalTransactionsLoading(false);
      }
    }

    void loadHistoricalTransactions();
    return () => { active = false; };
  }, [calendarCurrentMonthKey, isPersonal, supabase]);

  useEffect(() => {
    if (isPersonal || typeof window === "undefined") {
      setLoadingGoals(false);
      return;
    }

    let active = true;
    async function loadFinanceGoals() {
      setLoadingGoals(true);
      const { data, error: loadError } = await supabase
        .from("clinic_finance_monthly_goals")
        .select("month, monthly_goal");

      if (loadError) {
        if (active) {
          const migrationHint = isMissingFinanceMigrationObject(loadError)
            ? " Aplique a migration 202611130001_clinic_finance_monthly_goals.sql no Supabase."
            : "";
          setFinanceError(`Não foi possível carregar as metas do sistema: ${loadError.message}.${migrationHint}`);
          setLoadingGoals(false);
        }
        return;
      }

      try {
        let rows = data ?? [];
        if (rows.length === 0) {
          const raw = window.localStorage.getItem(clinicFinanceGoalsStorageKey);
          const parsed: unknown = raw ? JSON.parse(raw) : {};
          if (!parsed || typeof parsed !== "object") throw new Error("formato inválido");
          const stored = parsed as { monthly_goals?: unknown };
          const legacyGoals = stored.monthly_goals && typeof stored.monthly_goals === "object"
            ? Object.entries(stored.monthly_goals)
              .filter(([key, value]) => /^\d{4}-\d{2}$/.test(key) && typeof value === "number" && Number.isFinite(value) && value >= 0)
              .map(([goalMonth, monthly_goal]) => ({ month: goalMonth, monthly_goal }))
            : [];
          if (legacyGoals.length > 0) {
            const { error: migrationError } = await supabase
              .from("clinic_finance_monthly_goals")
              .upsert(legacyGoals, { onConflict: "month" });
            if (migrationError) throw migrationError;
            rows = legacyGoals;
          }
        }

        const monthlyGoals = Object.fromEntries(rows
          .filter((row) => /^\d{4}-\d{2}$/.test(row.month))
          .map((row) => [row.month, Number(row.monthly_goal)])
          .filter(([, value]) => Number.isFinite(value) && value >= 0));
        if (active) setMonthlyGoalsByMonth(monthlyGoals);
      } catch (error) {
        if (active) {
          setFinanceError(`Não foi possível migrar/carregar as metas do sistema: ${error instanceof Error ? error.message : "dados inválidos"}`);
        }
      } finally {
        if (active) setLoadingGoals(false);
      }
    }

    void loadFinanceGoals();
    return () => { active = false; };
  }, [isPersonal, supabase]);

  useEffect(() => {
    setGoalSaveMessage("");
  }, [month]);

  useEffect(() => {
    setGoalInputs({ monthly: toAccountingInput(String(monthlyGoalsByMonth[month] ?? 20000)) });
  }, [month, monthlyGoalsByMonth]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    window.localStorage.setItem(personalClinicCategoriesKey, JSON.stringify(categories));
  }, [categories, isPersonal]);

  useEffect(() => {
    setNewTransaction((previous) => previous.date.startsWith(`${month}-`)
      ? previous
      : { ...previous, date: `${month}-01` });
  }, [month]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    window.localStorage.setItem(personalClinicProtocolsKey, JSON.stringify(protocols));
  }, [isPersonal, protocols]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    if (loadedPersonalRowsMonth !== month) return;
    const rowsByMonth = readPersonalRowsByMonth();
    rowsByMonth[month] = rows;
    window.localStorage.setItem(personalClinicRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, loadedPersonalRowsMonth, month, rows]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    const rowsByMonth = readPersonalSecondaryRowsByMonth();
    rowsByMonth[month] = personalSecondaryRows;
    window.localStorage.setItem(personalSecondaryRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, month, personalSecondaryRows]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    const rowsByMonth = readPersonalTertiaryRowsByMonth();
    rowsByMonth[month] = personalTertiaryRows;
    window.localStorage.setItem(personalTertiaryRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, month, personalTertiaryRows]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined") return;
    const rowsByMonth = readPersonalNonEssentialRowsByMonth();
    rowsByMonth[month] = nonEssentialRows;
    window.localStorage.setItem(personalNonEssentialRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, month, nonEssentialRows]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined" || loadedPersonalVehicleMonth !== month) return;
    const rowsByMonth = readPersonalVehicleExpenseRowsByMonth();
    rowsByMonth[month] = vehicleExpenseRows;
    window.localStorage.setItem(personalVehicleExpenseRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, loadedPersonalVehicleMonth, month, vehicleExpenseRows]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined" || loadedPersonalMealsMonth !== month) return;
    const rowsByMonth = readPersonalMealExpenseRowsByMonth();
    rowsByMonth[month] = mealExpenseRows;
    window.localStorage.setItem(personalMealExpenseRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [isPersonal, loadedPersonalMealsMonth, mealExpenseRows, month]);

  useEffect(() => {
    if (!isPersonal || typeof window === "undefined" || loadedPersonalExtrasMonth !== month) return;
    const rowsByMonth = readPersonalExtraExpenseRowsByMonth();
    rowsByMonth[month] = extraExpenseRows;
    window.localStorage.setItem(personalExtraExpenseRowsByMonthKey, JSON.stringify(rowsByMonth));
  }, [extraExpenseRows, isPersonal, loadedPersonalExtrasMonth, month]);

  async function addProtocol() {
    const name = newProtocol.name.trim().toUpperCase();
    const value = toAccountingInput(newProtocol.value.trim());
    if (!name) return;

    if (isPersonal) {
      setProtocols((prev) => [...prev, { name, value }]);
      setNewProtocol({ name: "", value: "" });
      return;
    }

    const { error } = await supabase
      .from("protocols")
      .insert({ name, value, sort_order: protocols.length });
    if (error) {
      setFinanceError(`Não foi possível criar o protocolo: ${error.message}`);
      return;
    }
    setProtocols((prev) => [...prev, { name, value }]);
    setNewProtocol({ name: "", value: "" });
    setFinanceError(null);
  }

  async function removeProtocol(idx: number) {
    const name = protocols[idx].name;
    if (isPersonal) {
      setProtocols((prev) => prev.filter((_, i) => i !== idx));
      return;
    }
    const { error: deleteError } = await supabase.from("protocols").delete().eq("name", name);
    if (deleteError) {
      setFinanceError(`Não foi possível excluir o protocolo: ${deleteError.message}`);
      return;
    }
    setProtocols((prev) => prev.filter((_, i) => i !== idx));
    setFinanceError(null);
  }

  async function confirmEditProto(idx: number) {
    const oldName = protocols[idx].name;
    const newName = editingProtoVal.name.trim().toUpperCase();
    const newValue = toAccountingInput(editingProtoVal.value.trim());
    if (!newName) { setEditingProtoIdx(null); return; }

    if (isPersonal) {
      setProtocols((prev) => prev.map((p, i) => i === idx ? { name: newName, value: newValue } : p));
      setEditingProtoIdx(null);
      return;
    }

    const { error: updateError } = await supabase
      .from("protocols")
      .update({ name: newName, value: newValue })
      .eq("name", oldName);
    if (updateError) {
      setFinanceError(`Não foi possível atualizar o protocolo: ${updateError.message}`);
      return;
    }
    setProtocols((prev) => prev.map((p, i) => i === idx ? { name: newName, value: newValue } : p));
    setFinanceError(null);
    setEditingProtoIdx(null);
  }

  // Keep the legacy single-price list from changing a transaction's amount.
  function handleDescriptionChange(rowId: number, desc: string) {
    const row = rows.find((item) => item.id === rowId);
    updateRow(rowId, {
      description: desc,
      ...(row?.financeCatalogId ? {
        financeCatalogId: null,
        priceVersionId: null,
        machineCode: null,
        unitCostSnapshot: null,
        manualPriceOverride: null,
        priceOverrideNote: null,
      } : {}),
    });
  }

  async function addCategory() {
    const trimmed = newCat.trim();
    if (!trimmed) { setNewCat(""); return; }
    const existingFinanceCategory = financeCategories.find((category) => category.name === trimmed);
    if (hasFinanceCatalogSchema && existingFinanceCategory) {
      if (!existingFinanceCategory.is_active) {
        const { error } = await supabase
          .from("clinic_finance_categories")
          .update({ is_active: true })
          .eq("id", existingFinanceCategory.id);
        if (error) {
          setFinanceError(`Não foi possível reativar a categoria: ${error.message}`);
          return;
        }
        setFinanceCategories((prev) => prev.map((category) => category.id === existingFinanceCategory.id
          ? { ...category, is_active: true }
          : category));
      }
      setNewCat("");
      setFinanceError(null);
      return;
    }
    if (categories.includes(trimmed)) { setNewCat(""); return; }
    if (isPersonal) {
      setCategories((prev) => [...prev, trimmed]);
      setNewCat("");
      return;
    }
    if (hasFinanceCatalogSchema) {
      const { data, error } = await supabase
        .from("clinic_finance_categories")
        .insert({ name: trimmed, transaction_kind: "both" })
        .select("id, name, transaction_kind, is_active")
        .single();
      if (error) {
        setFinanceError(`Não foi possível criar a categoria: ${error.message}`);
        return;
      }
      setFinanceCategories((prev) => [...prev, data as ClinicFinanceCategory]);
      setCategories((prev) => [...prev, trimmed]);
      setNewCat("");
      return;
    }
    const { error } = await supabase.from("categories").insert({ name: trimmed, sort_order: categories.length });
    if (error) {
      setFinanceError(`Não foi possível criar a categoria: ${error.message}`);
      return;
    }
    setCategories((prev) => [...prev, trimmed]);
    setNewCat("");
  }

  async function removeCategory(cat: string) {
    if (isPersonal) {
      setCategories((prev) => prev.filter((c) => c !== cat));
      if (editingCatIdx !== null) setEditingCatIdx(null);
      return;
    }
    if (hasFinanceCatalogSchema) {
      const category = financeCategories.find((item) => item.name === cat);
      if (!category) {
        setFinanceError(`Não foi possível localizar a categoria “${cat}”. Atualize a página e tente novamente.`);
        return;
      }
      const { error } = await supabase
        .from("clinic_finance_categories")
        .update({ is_active: false })
        .eq("id", category.id);
      if (error) {
        setFinanceError(`Não foi possível desativar a categoria: ${error.message}`);
        return;
      }
      setFinanceCategories((prev) => prev.map((item) => item.id === category.id ? { ...item, is_active: false } : item));
      return;
    }
    const { data: linkedRows, error: lookupError } = await supabase
      .from("clinic_transactions")
      .select("id")
      .eq("category", cat)
      .limit(1);
    if (lookupError) {
      setFinanceError(`Não foi possível verificar o histórico da categoria: ${lookupError.message}`);
      return;
    }
    if (linkedRows?.length) {
      setFinanceError(`“${cat}” possui lançamentos históricos e não foi excluída. O schema atual não oferece desativação segura; essa opção será adicionada na etapa de categorias.`);
      return;
    }
    const { error: deleteError } = await supabase.from("categories").delete().eq("name", cat);
    if (deleteError) {
      setFinanceError(`Não foi possível excluir a categoria: ${deleteError.message}`);
      return;
    }
    setCategories((prev) => prev.filter((c) => c !== cat));
    if (editingCatIdx !== null) setEditingCatIdx(null);
  }

  async function setFinanceCategoryActive(category: ClinicFinanceCategory, isActive: boolean) {
    const { error } = await supabase
      .from("clinic_finance_categories")
      .update({ is_active: isActive })
      .eq("id", category.id);
    if (error) {
      setFinanceError(`Não foi possível ${isActive ? "ativar" : "desativar"} a categoria: ${error.message}`);
      return;
    }
    setFinanceCategories((prev) => prev.map((item) => item.id === category.id ? { ...item, is_active: isActive } : item));
    setFinanceError(null);
  }

  function changeTransactionStatus(rowId: number, status: ClinicTx["transactionStatus"]) {
    updateRow(rowId, { transactionStatus: status });
  }

  async function confirmEditCat(idx: number) {
    const trimmed = editingCatValue.trim();
    if (!trimmed) { setEditingCatIdx(null); return; }
    const oldName = categories[idx];

    if (isPersonal) {
      if (oldName !== trimmed) {
        setRows((prev) => prev.map((r) => r.category === oldName ? { ...r, category: trimmed as ClinicTxCategory } : r));
      }
      setCategories((prev) => prev.map((c, i) => i === idx ? trimmed : c));
      setEditingCatIdx(null);
      return;
    }

    if (hasFinanceCatalogSchema) {
      const category = financeCategories.find((item) => item.name === oldName);
      if (!category) {
        setFinanceError(`Não foi possível localizar a categoria “${oldName}”. Atualize a página e tente novamente.`);
        return;
      }
      const { error } = await supabase
        .from("clinic_finance_categories")
        .update({ name: trimmed })
        .eq("id", category.id);
      if (error) {
        setFinanceError(`Não foi possível renomear a categoria: ${error.message}`);
        return;
      }
      setFinanceCategories((prev) => prev.map((item) => item.id === category.id ? { ...item, name: trimmed } : item));
      setCategories((prev) => prev.map((item, i) => i === idx ? trimmed : item));
      setFinanceError(null);
      setEditingCatIdx(null);
      return;
    }

    if (oldName !== trimmed) {
      const { data: linkedRows, error: lookupError } = await supabase
        .from("clinic_transactions")
        .select("id")
        .eq("category", oldName)
        .limit(1);
      if (lookupError) {
        setFinanceError(`Não foi possível verificar o histórico da categoria: ${lookupError.message}`);
        return;
      }
      if (linkedRows?.length) {
        setFinanceError(`“${oldName}” possui lançamentos históricos e não foi renomeada para preservar os registros. A renomeação sem reclassificar vendas será adicionada com o novo cadastro de categorias.`);
        return;
      }
    }
    const { error: updateError } = await supabase.from("categories").update({ name: trimmed }).eq("name", oldName);
    if (updateError) {
      setFinanceError(`Não foi possível atualizar a categoria: ${updateError.message}`);
      return;
    }
    setCategories((prev) => prev.map((c, i) => i === idx ? trimmed : c));
    setFinanceError(null);
    setEditingCatIdx(null);
  }

  // Sugestões: apenas protocolos/serviços
  const allDescSuggestions = Array.from(new Set([
    ...protocols.map((p) => p.name.toUpperCase()),
  ])).filter(Boolean);
  function updateRow(
    id: number,
    patch: Partial<ClinicTx>,
    options?: { selectedCatalogPrice?: boolean; persist?: boolean },
  ) {
    const existingRow = rows.find((row) => row.id === id);
    const snapshot = existingRow?.profitabilitySnapshot;
    let updatedPatch = patch;
    if (hasProfitabilitySchema && snapshot
      && options?.persist !== false
      && (patch.value !== undefined || patch.discount !== undefined || patch.juros !== undefined || patch.date !== undefined)) {
      try {
        const quantity = Number(snapshot.quantity ?? existingRow?.serviceQuantity ?? 1);
        const savedProducts = snapshot.products;
        if (!Array.isArray(savedProducts)) throw new Error("Os custos históricos do protocolo estão incompletos.");
        const products = savedProducts.map((entry) => {
          if (!entry || typeof entry !== "object") throw new Error("Um insumo do snapshot está inválido.");
          const product = entry as Record<string, unknown>;
          if (typeof product.name !== "string"
            || !["ml", "g", "unidade"].includes(String(product.unitMeasure))) {
            throw new Error("Um insumo do snapshot não contém nome ou unidade válidos.");
          }
          return {
            name: product.name,
            unitMeasure: product.unitMeasure as "ml" | "g" | "unidade",
            unitCost: Number(product.unitCost),
            quantity: Number(product.quantityPerSession),
          };
        });
        const nextRow = { ...existingRow, ...patch };
        const interest = parseBRL(nextRow.juros);
        const saleAmount = parseBRL(nextRow.value) + interest;
        const paymentFeePercent = Number(snapshot.paymentFeePercent);
        const variableTaxPercent = Number(snapshot.variableTaxPercent);
        const result = calculateProtocolProfitability({
          salePrice: saleAmount / quantity,
          discount: parseBRL(nextRow.discount),
          quantity,
          durationMinutes: Number(snapshot.durationMinutes),
          products,
          energyCost: Number(snapshot.energyCost) / quantity,
          disposablesCost: Number(snapshot.disposablesCost) / quantity,
          variableLaborCost: Number(snapshot.variableLaborCost) / quantity,
          paymentFeePercent,
          variableTaxPercent,
          otherVariableCost: Number(snapshot.otherVariableCost) / quantity,
        });
        updatedPatch = {
          ...patch,
          profitabilitySnapshot: {
            ...snapshot,
            ...result,
            grossSaleAmount: saleAmount,
            baseSaleAmount: parseBRL(nextRow.value),
            discount: parseBRL(nextRow.discount),
            interest,
            paymentFeePercent,
            variableTaxPercent,
            saleDate: nextRow.date,
          },
        };
      } catch (snapshotError) {
        setFinanceError(snapshotError instanceof Error
          ? `Lançamento não salvo: ${snapshotError.message}`
          : "Lançamento não salvo porque não foi possível recalcular a rentabilidade histórica.");
        return;
      }
    }
    const catalogPrice = existingRow?.priceVersionId
      ? financePriceVersions.find((version) => version.id === existingRow.priceVersionId)
      : null;
    const baselineValue = catalogPrice
      ? String(catalogPrice.amount * (existingRow?.serviceQuantity ?? 1))
      : existingRow?.value;
    const changesCatalogPrice = Boolean(
      !isPersonal &&
      existingRow?.financeCatalogId &&
      updatedPatch.value !== undefined &&
      brlInputToCents(updatedPatch.value) !== brlInputToCents(baselineValue ?? "") &&
      !options?.selectedCatalogPrice
    );
    const persistedPatch = !isPersonal && existingRow?.financeCatalogId && updatedPatch.value !== undefined && !options?.selectedCatalogPrice
      ? { ...updatedPatch, manualPriceOverride: changesCatalogPrice }
      : updatedPatch;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...persistedPatch } : r)));
    if (!isPersonal) {
      setSalesHistoryRows((prev) => prev.map((row) => row.id === id ? { ...row, ...persistedPatch } : row));
    }

    if (isPersonal || options?.persist === false) return;

    const dbPatch: Record<string, unknown> = {};
    if (persistedPatch.date !== undefined) dbPatch.date = persistedPatch.date;
    if (persistedPatch.description !== undefined) dbPatch.description = persistedPatch.description;
    if (persistedPatch.category !== undefined) dbPatch.category = persistedPatch.category;
    if (persistedPatch.type !== undefined) dbPatch.type = persistedPatch.type;
    if (persistedPatch.value !== undefined) dbPatch.value = persistedPatch.value;
    if (persistedPatch.discount !== undefined) dbPatch.discount = persistedPatch.discount || "";
    if (persistedPatch.juros !== undefined && hasJurosColumn) dbPatch.juros = persistedPatch.juros || "";
    if (persistedPatch.paid !== undefined && hasPaymentStatusColumn) dbPatch.payment_status = persistedPatch.paid ? "paid" : "pending";
    if (persistedPatch.paymentStatus !== undefined && hasPaymentStatusColumn) dbPatch.payment_status = persistedPatch.paymentStatus;
    if (persistedPatch.paymentMethod !== undefined) dbPatch.payment_method = persistedPatch.paymentMethod;
    if (persistedPatch.transactionStatus !== undefined) dbPatch.transaction_status = persistedPatch.transactionStatus;
    if (persistedPatch.financeCatalogId !== undefined) dbPatch.finance_catalog_id = persistedPatch.financeCatalogId;
    if (persistedPatch.financeCategoryId !== undefined) dbPatch.finance_category_id = persistedPatch.financeCategoryId;
    if (persistedPatch.priceVersionId !== undefined) dbPatch.price_version_id = persistedPatch.priceVersionId;
    if (persistedPatch.machineCode !== undefined) dbPatch.machine_code = persistedPatch.machineCode;
    if (persistedPatch.manualPriceOverride !== undefined) dbPatch.manual_price_override = persistedPatch.manualPriceOverride;
    if (persistedPatch.priceOverrideNote !== undefined) dbPatch.price_override_note = persistedPatch.priceOverrideNote;
    if (persistedPatch.unitCostSnapshot !== undefined) dbPatch.unit_cost_snapshot = persistedPatch.unitCostSnapshot;
    if (persistedPatch.serviceQuantity !== undefined && hasProfitabilitySchema) dbPatch.service_quantity = persistedPatch.serviceQuantity;
    if (persistedPatch.profitabilitySnapshot !== undefined && hasProfitabilitySchema) dbPatch.profitability_snapshot = persistedPatch.profitabilitySnapshot;

    if (Object.keys(dbPatch).length === 0) return;

    supabase
      .from("clinic_transactions")
      .update(dbPatch)
      .eq("id", id)
      .then(({ error }) => {
        if (error) {
          console.error("Erro ao atualizar lançamento:", error);
          setFinanceError(`Não foi possível salvar o lançamento: ${error.message}`);
        }
      });
  }

  async function selectCatalogItem(rowId: number, catalogId: number) {
    const item = financeCatalog.find((catalogItem) => catalogItem.id === catalogId);
    const row = rows.find((candidate) => candidate.id === rowId);
    if (!item || !row) return;
    if (!item.is_active || item.regulatory_status !== "approved") {
      setFinanceError("Este item não está ativo e aprovado para lançamento.");
      return;
    }
    const saleDate = row.date || clinicLocalDateString(new Date());
    const price = getClinicPriceForDate(financePriceVersions, item.id, saleDate);
    if (!price) {
      setFinanceError(`Não há preço vigente para ${item.name} em ${new Date(`${saleDate}T00:00:00`).toLocaleDateString("pt-BR")}.`);
      return;
    }
    let profitabilitySnapshot: Record<string, unknown> | null = null;
    if (item.item_type === "service" && hasProfitabilitySchema) {
      try {
        profitabilitySnapshot = await createSaleProfitabilitySnapshot(
          item,
          saleDate,
          price.amount,
          parseBRL(row.discount),
          parseBRL(row.juros),
          1,
          price.id,
        );
      } catch (snapshotError) {
        setFinanceError(snapshotError instanceof Error ? snapshotError.message : "Não foi possível registrar os custos do protocolo.");
        return;
      }
    }
    const category = financeCategories.find((candidate) => candidate.name === item.category_name);
    updateRow(rowId, {
      ...(row.date ? {} : { date: saleDate }),
      description: item.name,
      category: item.category_name as ClinicTxCategory,
      type: "Receita",
      value: toAccountingInput(String(price.amount)),
      financeCatalogId: item.id,
      financeCategoryId: category?.id ?? null,
      priceVersionId: price.id,
      machineCode: item.machine_code,
      manualPriceOverride: false,
      unitCostSnapshot: item.unit_cost,
      ...(item.item_type === "service" && hasProfitabilitySchema
        ? { serviceQuantity: 1, profitabilitySnapshot }
        : {}),
      transactionStatus: "confirmed",
    }, { selectedCatalogPrice: true });
    setFinanceError(item.item_type === "service" && hasProfitabilitySchema && !profitabilitySnapshot
      ? `Lançamento preparado, mas ${item.name} ainda não tem composição de custos.`
      : null);
  }

  async function addCatalogItem() {
    const name = newCatalogItem.name.trim();
    const amount = parseBRL(newCatalogItem.price);
    if (!name || !newCatalogItem.categoryName || !newCatalogItem.price.trim() || !Number.isFinite(amount) || amount <= 0 || !newCatalogItem.validFrom) {
      setFinanceError("Informe nome, categoria, preço válido e data de vigência.");
      return;
    }

    const { data: item, error: itemError } = await supabase
      .from("clinic_finance_catalog")
      .insert({
        name,
        item_type: newCatalogItem.itemType,
        machine_code: newCatalogItem.machineCode,
        category_name: newCatalogItem.categoryName,
        is_active: false,
        regulatory_status: "pending_review",
      })
      .select("id, name, item_type, machine_code, category_name, is_active, regulatory_status, unit_cost")
      .single();
    if (itemError) {
      setFinanceError(`Não foi possível criar o item: ${itemError.message}`);
      return;
    }

    const { data: version, error: priceError } = await supabase
      .from("clinic_finance_price_versions")
      .insert({
        catalog_id: item.id,
        amount,
        valid_from: newCatalogItem.validFrom,
      })
      .select("id, catalog_id, amount, valid_from")
      .single();
    setFinanceCatalog((prev) => [...prev, item as ClinicFinanceCatalogItem]);
    setNewCatalogItem((prev) => ({ ...prev, name: "", price: "" }));
    if (priceError) {
      setFinanceError(`O item foi criado, mas o preço inicial não foi salvo: ${priceError.message}`);
      return;
    }
    if (version) setFinancePriceVersions((prev) => [...prev, version as ClinicFinancePriceVersion]);
    setFinanceError(null);
  }

  async function appendCatalogPrice(item: ClinicFinanceCatalogItem) {
    const amount = parseBRL(newCatalogPrices[item.id] ?? "");
    const validFrom = newCatalogPriceDates[item.id] ?? "";
    if (!newCatalogPrices[item.id]?.trim() || !Number.isFinite(amount) || amount <= 0 || !validFrom) {
      setFinanceError("Informe um preço válido e a data em que ele começa a valer.");
      return;
    }
    const todayDate = clinicLocalDateString(new Date());
    const latestVersion = financePriceVersions
      .filter((version) => version.catalog_id === item.id)
      .reduce<string | null>((latest, version) => !latest || version.valid_from > latest ? version.valid_from : latest, null);
    if (validFrom < todayDate || (latestVersion && validFrom <= latestVersion)) {
      setFinanceError("Para preservar os lançamentos anteriores, o novo preço deve começar a valer hoje ou em uma data futura, depois da última versão cadastrada.");
      return;
    }
    const { data, error } = await supabase
      .from("clinic_finance_price_versions")
      .insert({ catalog_id: item.id, amount, valid_from: validFrom })
      .select("id, catalog_id, amount, valid_from")
      .single();
    if (error) {
      setFinanceError(`Não foi possível registrar a nova versão de preço: ${error.message}`);
      return;
    }
    if (data) setFinancePriceVersions((prev) => [...prev, data as ClinicFinancePriceVersion]);
    setNewCatalogPrices((prev) => ({ ...prev, [item.id]: "" }));
    setFinanceError(null);
  }

  async function updateCatalogRegulatoryStatus(
    item: ClinicFinanceCatalogItem,
    regulatoryStatus: ClinicFinanceCatalogItem["regulatory_status"],
  ) {
    const patch = {
      regulatory_status: regulatoryStatus,
      ...(regulatoryStatus === "approved" ? {} : { is_active: false }),
    };
    const { error } = await supabase
      .from("clinic_finance_catalog")
      .update(patch)
      .eq("id", item.id);
    if (error) {
      setFinanceError(`Não foi possível atualizar a situação regulatória: ${error.message}`);
      return;
    }
    setFinanceCatalog((prev) => prev.map((entry) => entry.id === item.id
      ? { ...entry, ...patch }
      : entry));
    setFinanceError(null);
  }

  async function toggleCatalogItem(item: ClinicFinanceCatalogItem) {
    if (item.regulatory_status !== "approved") {
      setFinanceError("Só é possível ativar itens com regularidade marcada como verificada.");
      return;
    }
    const isActive = !item.is_active;
    const { error } = await supabase
      .from("clinic_finance_catalog")
      .update({ is_active: isActive })
      .eq("id", item.id);
    if (error) {
      setFinanceError(`Não foi possível atualizar o item: ${error.message}`);
      return;
    }
    setFinanceCatalog((prev) => prev.map((entry) => entry.id === item.id
      ? { ...entry, is_active: isActive }
      : entry));
    setFinanceError(null);
  }

  async function updateCatalogCost(item: ClinicFinanceCatalogItem) {
    const rawCost = newCatalogCosts[item.id] ?? "";
    const unitCost = rawCost.trim() ? parseBRL(rawCost) : null;
    if (unitCost !== null && (!Number.isFinite(unitCost) || unitCost < 0)) {
      setFinanceError("Informe um custo válido ou deixe o campo vazio.");
      return;
    }
    const { error } = await supabase
      .from("clinic_finance_catalog")
      .update({ unit_cost: unitCost })
      .eq("id", item.id);
    if (error) {
      setFinanceError(`Não foi possível salvar o custo: ${error.message}`);
      return;
    }
    setFinanceCatalog((prev) => prev.map((entry) => entry.id === item.id
      ? { ...entry, unit_cost: unitCost }
      : entry));
    setFinanceError(null);
  }

  function markPendingRow(id: number) {
    setPendingRowIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function releasePendingRow(id: number) {
    setPendingRowIds((prev) => prev.filter((pendingId) => pendingId !== id));
  }

  async function addRow() {
    if (isPersonal) {
      const row: ClinicTx = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
        description: "",
        category: "Outros",
        type: "Despesa",
        value: "",
        discount: "",
        juros: "",
        paid: false,
      };
      setRows((prev) => [...prev, row]);
      markPendingRow(row.id);
      setEditId(row.id);
      return;
    }

    try {
      setFinanceError(null);
      const newRowData = {
        month,
        date: "",
        description: "",
        category: "Atendimentos" as ClinicTxCategory,
        type: "Receita" as ClinicTxType,
        value: "",
        discount: "",
        ...(hasJurosColumn ? { juros: "" } : {}),
        row_order: rows.length,
      };
      console.log("📝 Tentando adicionar linha com dados:", newRowData);
      const { data, error } = await supabase
        .from("clinic_transactions")
        .insert(newRowData)
        .select()
        .single();
      
      if (error) {
        console.error("❌ Erro ao adicionar linha:", error);
        setFinanceError(`Não foi possível adicionar o lançamento: ${error.message}`);
        alert(`Erro ao adicionar linha: ${error.message}`);
        return;
      }
      
      if (data) {
        console.log("✅ Linha adicionada com sucesso:", data);
        const row: ClinicTx = {
          id: data.id as number,
          date: data.date as string,
          description: data.description as string,
          category: data.category as ClinicTxCategory,
          type: data.type as ClinicTxType,
          value: toAccountingInput(data.value as string),
          discount: toAccountingInput((data.discount as string) || ""),
          juros: toAccountingInput((data as { juros?: string }).juros ?? ""),
        };
        setRows((prev) => [...prev, row]);
        markPendingRow(row.id);
        setEditId(row.id);
      }
    } catch (err) {
      console.error("❌ Exceção ao adicionar linha:", err);
      const message = err instanceof Error ? err.message : "Desconhecido";
      setFinanceError(`Não foi possível adicionar o lançamento: ${message}`);
      alert(`Erro inesperado: ${message}`);
    }
  }

  async function createSaleProfitabilitySnapshot(
    item: ClinicFinanceCatalogItem,
    saleDate: string,
    totalAmount: number,
    discount: number,
    interest: number,
    quantity: number,
    priceVersionId: number | null,
  ): Promise<Record<string, unknown> | null> {
    if (!hasProfitabilitySchema || item.item_type !== "service") return null;

    const { data: recipe, error: recipeError } = await supabase
      .from("clinic_protocol_recipes")
      .select("id, duration_minutes")
      .eq("catalog_id", item.id)
      .maybeSingle();
    if (recipeError) throw new Error(`Não foi possível carregar a composição do protocolo: ${recipeError.message}`);
    if (!recipe) return null;

    const { data: recipeItems, error: recipeItemsError } = await supabase
      .from("clinic_protocol_recipe_items")
      .select("product_catalog_id, quantity")
      .eq("recipe_id", recipe.id);
    if (recipeItemsError) throw new Error(`Não foi possível carregar os insumos do protocolo: ${recipeItemsError.message}`);

    const ingredientIds = (recipeItems ?? []).map((ingredient) => Number(ingredient.product_catalog_id));
    const { data: ingredientCatalog, error: ingredientCatalogError } = ingredientIds.length
      ? await supabase
        .from("clinic_finance_catalog")
        .select("id, name, unit_cost, unit_measure")
        .in("id", ingredientIds)
      : { data: [], error: null };
    if (ingredientCatalogError) throw new Error(`Não foi possível carregar os custos dos insumos: ${ingredientCatalogError.message}`);

    let energyCost = 0;
    let machineEnergySnapshot: Record<string, number> | null = null;
    if (item.machine_code === "horizontal_sunray" || item.machine_code === "vertical_fiorini") {
      const { data: energySettings, error: energyError } = await supabase
        .from("clinic_machine_energy_settings")
        .select("power_watts, price_per_kwh")
        .eq("machine_code", item.machine_code)
        .maybeSingle();
      if (energyError) throw new Error(`Não foi possível carregar a configuração de energia da máquina: ${energyError.message}`);
      if (energySettings) {
        const energy = calculateMachineEnergy(
          Number(energySettings.power_watts),
          Number(energySettings.price_per_kwh),
          Number(recipe.duration_minutes),
        );
        energyCost = energy.sessionCost;
        machineEnergySnapshot = {
          powerWatts: Number(energySettings.power_watts),
          pricePerKwh: Number(energySettings.price_per_kwh),
          kwhPerHour: energy.kwhPerHour,
          costPerHour: energy.costPerHour,
        };
      }
    }

    const productDetails = new Map((ingredientCatalog ?? []).map((product) => [Number(product.id), product]));
    const products = (recipeItems ?? []).map((ingredient) => {
      const product = productDetails.get(Number(ingredient.product_catalog_id));
      if (!product || product.unit_cost === null || !["ml", "g", "unidade"].includes(product.unit_measure)) {
        throw new Error(`O custo ou a unidade de um insumo do protocolo "${item.name}" está incompleto.`);
      }
      return {
        name: String(product.name),
        unitCost: Number(product.unit_cost),
        quantity: Number(ingredient.quantity),
        unitMeasure: product.unit_measure as "ml" | "g" | "unidade",
      };
    });

    const calculated = calculateProtocolProfitability({
      salePrice: (totalAmount + interest) / quantity,
      discount,
      quantity,
      durationMinutes: Number(recipe.duration_minutes),
      products,
      energyCost,
    });

    return {
      ...calculated,
      protocolName: item.name,
      machineCode: item.machine_code,
      machineEnergy: machineEnergySnapshot,
      energySettingsConfigured: machineEnergySnapshot !== null,
      salePricePerSession: Math.round((totalAmount + interest) / quantity * 100) / 100,
      grossSaleAmount: totalAmount + interest,
      baseSaleAmount: totalAmount,
      discount,
      interest,
      paymentFeePercent: 0,
      variableTaxPercent: 0,
      saleDate,
      priceVersionId,
    };
  }

  async function createClinicTransaction() {
    const isOtherDescription = newTransaction.description.trim().toLocaleLowerCase("pt-BR") === "outros";
    const description = (isOtherDescription ? otherTransactionDescription : newTransaction.description).trim();
    const amount = parseBRL(newTransaction.value);
    const discount = parseBRL(newTransaction.discount);
    const juros = parseBRL(newTransaction.juros);
    const quantity = Number(newTransaction.quantity);
    const saleDate = newTransaction.date;
    if (!saleDate || saleDate.slice(0, 7) !== month) {
      setFinanceError("A data do lançamento precisa pertencer ao período selecionado.");
      return;
    }
    if (!description || !Number.isFinite(amount) || amount <= 0 || discount > amount) {
      setFinanceError(isOtherDescription
        ? "Descreva do que se trata e informe um valor válido; o desconto não pode superar o valor."
        : "Informe descrição e valor válidos; o desconto não pode superar o valor.");
      return;
    }
    if (newTransaction.type === "Receita" && hasProfitabilitySchema
      && newTransaction.catalogId
      && financeCatalog.find((item) => item.id === Number(newTransaction.catalogId))?.item_type === "service"
      && (!Number.isInteger(quantity) || quantity <= 0)) {
      setFinanceError("Informe uma quantidade inteira de sessões maior que zero.");
      return;
    }
    if (juros > 0 && !hasJurosColumn) {
      setFinanceError("Não foi possível salvar o acréscimo: a estrutura financeira ainda não possui esse campo.");
      return;
    }

    const selectedCatalogItem = newTransaction.catalogId
      ? financeCatalog.find((item) => item.id === Number(newTransaction.catalogId))
      : null;
    const selectedPrice = selectedCatalogItem
      ? getClinicPriceForDate(financePriceVersions, selectedCatalogItem.id, saleDate)
      : null;
    if (newTransaction.catalogId && (!selectedCatalogItem || !selectedPrice)) {
      setFinanceError("Não há preço vigente para o item escolhido nessa data.");
      return;
    }
    if (selectedCatalogItem && (!selectedCatalogItem.is_active || selectedCatalogItem.regulatory_status !== "approved")) {
      setFinanceError("O item escolhido não está ativo e aprovado para lançamento.");
      return;
    }

    let profitabilitySnapshot: Record<string, unknown> | null = null;
    if (selectedCatalogItem && newTransaction.type === "Receita" && hasProfitabilitySchema) {
      try {
        profitabilitySnapshot = await createSaleProfitabilitySnapshot(
          selectedCatalogItem,
          saleDate,
          amount,
          discount,
          juros,
          quantity,
          selectedPrice?.id ?? null,
        );
      } catch (snapshotError) {
        setFinanceError(snapshotError instanceof Error ? snapshotError.message : "Não foi possível registrar os custos do protocolo.");
        return;
      }
    }

    const category = financeCategories.find((item) => item.name === newTransaction.category);
    const expectedCatalogTotal = selectedPrice
      ? selectedPrice.amount * (selectedCatalogItem?.item_type === "service" ? quantity : 1)
      : null;
    const manualPriceOverride = Boolean(expectedCatalogTotal !== null
      && brlInputToCents(newTransaction.value) !== Math.round(expectedCatalogTotal * 100));
    const transaction: Record<string, unknown> = {
      month,
      date: saleDate,
      description,
      category: newTransaction.category,
      type: newTransaction.type,
      value: toAccountingInput(newTransaction.value),
      discount: toAccountingInput(newTransaction.discount),
      row_order: rows.length,
    };
    if (hasJurosColumn) transaction.juros = toAccountingInput(newTransaction.juros);
    if (hasPaymentStatusColumn) transaction.payment_status = newTransaction.paymentStatus;
    if (hasProfitabilitySchema && selectedCatalogItem?.item_type === "service") {
      transaction.service_quantity = quantity;
      transaction.profitability_snapshot = profitabilitySnapshot;
    }
    if (hasFinanceCatalogSchema) {
      transaction.finance_catalog_id = selectedCatalogItem?.id ?? null;
      transaction.finance_category_id = category?.id ?? null;
      transaction.price_version_id = selectedPrice?.id ?? null;
      transaction.machine_code = selectedCatalogItem?.machine_code ?? null;
      transaction.unit_cost_snapshot = selectedCatalogItem?.unit_cost ?? null;
      transaction.manual_price_override = manualPriceOverride;
      transaction.price_override_note = manualPriceOverride ? "Valor ajustado manualmente no lançamento." : null;
      transaction.transaction_status = "confirmed";
    }

    const { data, error } = await supabase
      .from("clinic_transactions")
      .insert(transaction)
      .select("*")
      .single();
    if (error) {
      setFinanceError(`Não foi possível salvar o lançamento: ${error.message}`);
      return;
    }

    const savedRow: ClinicTx = {
      id: data.id as number,
      date: data.date as string,
      description: data.description as string,
      category: data.category as ClinicTxCategory,
      type: data.type as ClinicTxType,
      value: toAccountingInput(String(data.value ?? "")),
      discount: toAccountingInput(String(data.discount ?? "")),
      juros: toAccountingInput(String(data.juros ?? "")),
      paymentStatus: (data.payment_status as string | undefined) ?? null,
      paymentMethod: (data.payment_method as string | undefined) ?? null,
      transactionStatus: (data.transaction_status as ClinicTx["transactionStatus"]) ?? null,
      financeCatalogId: (data.finance_catalog_id as number | undefined) ?? null,
      financeCategoryId: (data.finance_category_id as number | undefined) ?? null,
      priceVersionId: (data.price_version_id as number | undefined) ?? null,
      machineCode: (data.machine_code as ClinicMachineCode | undefined) ?? null,
      manualPriceOverride: (data.manual_price_override as boolean | undefined) ?? null,
      priceOverrideNote: (data.price_override_note as string | undefined) ?? null,
      unitCostSnapshot: (data.unit_cost_snapshot as number | undefined) ?? null,
      serviceQuantity: (data.service_quantity as number | undefined) ?? 1,
      profitabilitySnapshot: (data.profitability_snapshot as Record<string, unknown> | undefined) ?? null,
    };
    setRows((previous) => [...previous, savedRow]);
    setSalesHistoryRows((previous) => [...previous, { ...savedRow, month }]);
    setNewTransaction({
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      type: "Receita",
      description: "",
      category: "Atendimentos",
      value: "",
      discount: "",
      juros: "",
      paymentStatus: "pending",
      catalogId: "",
      quantity: "1",
    });
    setShowDescriptionOptions(false);
    setShowNewTransactionDiscount(true);
    setShowNewTransactionJuros(true);
    setOtherTransactionDescription("");
    setShowNewTransactionModal(false);
    setFinanceError(selectedCatalogItem?.item_type === "service" && hasProfitabilitySchema && !profitabilitySnapshot
      ? "Lançamento salvo, mas esse protocolo ainda não tem composição de custos; não haverá contribuição calculada para esta venda."
      : null);
  }

  async function saveFinanceGoals(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const monthlyGoal = parseBRL(goalInputs.monthly);
    if (!goalInputs.monthly.trim() || !Number.isFinite(monthlyGoal) || monthlyGoal < 0) {
      setFinanceError("Informe uma meta mensal válida e igual ou maior que zero.");
      return;
    }
    setSavingGoals(true);
    if (typeof window === "undefined") {
      setSavingGoals(false);
      setFinanceError("Não foi possível salvar as metas neste ambiente.");
      return;
    }
    try {
      const { error: saveError } = await supabase
        .from("clinic_finance_monthly_goals")
        .upsert({ month, monthly_goal: monthlyGoal, updated_at: new Date().toISOString() }, { onConflict: "month" });
      if (saveError) throw saveError;

      const updatedMonthlyGoals = { ...monthlyGoalsByMonth, [month]: monthlyGoal };
      setMonthlyGoalsByMonth(updatedMonthlyGoals);
      setGoalInputs({ monthly: toAccountingInput(String(monthlyGoal)) });
      setSavingGoals(false);
      setGoalSaveMessage(`Meta de ${monthLabel} salva.`);
      setFinanceError(null);
    } catch (error) {
      setSavingGoals(false);
      const migrationHint = error && typeof error === "object" && "code" in error
        && isMissingFinanceMigrationObject({ code: String(error.code) })
        ? " Aplique a migration 202611130001_clinic_finance_monthly_goals.sql no Supabase."
        : "";
      setFinanceError(`Não foi possível salvar a meta no sistema: ${error instanceof Error ? error.message : "erro no banco de dados"}.${migrationHint}`);
    }
  }

  function addPersonalIncomeRow() {
    const row: ClinicTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      description: "",
      category: "Atendimentos",
      type: "Receita",
      value: "",
      discount: "",
      juros: "",
    };
    setRows((prev) => [...prev, row]);
    setSalesHistoryRows((prev) => [...prev, { ...row, month }]);
    markPendingRow(row.id);
    setEditId(row.id);
  }

  async function removeRow(id: number) {
    const row = rows.find((item) => item.id === id);
    if (!row || deletingRowsRef.current.has(id)) return;
    if (!window.confirm(`Excluir o lançamento "${row.description || "sem descrição"}"? Esta ação não pode ser desfeita.`)) {
      return;
    }
    deletingRowsRef.current.add(id);
    setDeletingRowIds((prev) => [...prev, id]);
    try {
      if (!isPersonal) {
        const { data, error } = await supabase.from("clinic_transactions").delete().eq("id", id).select("id");
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error("O banco não confirmou a exclusão. Verifique se o lançamento existe e se há permissão para excluí-lo.");
      }
      setRows((prev) => prev.filter((item) => item.id !== id));
      setSalesHistoryRows((prev) => prev.filter((item) => item.id !== id));
      if (!isPersonal) {
        setHistoricalClientTransactions((prev) => prev.filter((item) => item.id !== id));
        setPreviousMonthRows((prev) => prev.filter((item) => item.id !== id));
      }
      releasePendingRow(id);
      setEditId((current) => current === id ? null : current);
      setFinanceError(null);
    } catch (error) {
      setFinanceError(`Não foi possível excluir o lançamento: ${error instanceof Error ? error.message : "erro inesperado"}`);
    } finally {
      deletingRowsRef.current.delete(id);
      setDeletingRowIds((prev) => prev.filter((rowId) => rowId !== id));
    }
  }

  function updateNonEssentialRow(id: number, patch: Partial<ClinicTx>) {
    setNonEssentialRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch, type: "Despesa" } : r)));
  }

  function markNonEssentialPendingRow(id: number) {
    setNonEssentialPendingRowIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function releaseNonEssentialPendingRow(id: number) {
    setNonEssentialPendingRowIds((prev) => prev.filter((pendingId) => pendingId !== id));
  }

  function addNonEssentialRow() {
    const row: ClinicTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      description: "",
      category: "Gastos diversos",
      type: "Despesa",
      value: "",
      discount: "",
      juros: "",
    };
    setNonEssentialRows((prev) => [...prev, row]);
    markNonEssentialPendingRow(row.id);
    setNonEssentialEditId(row.id);
  }

  function removeNonEssentialRow(id: number) {
    setNonEssentialRows((prev) => prev.filter((r) => r.id !== id));
    releaseNonEssentialPendingRow(id);
    if (nonEssentialEditId === id) setNonEssentialEditId(null);
  }

  function addVehicleExpenseRow() {
    const row: ClinicTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      description: "",
      category: "Gastos diversos",
      type: "Despesa",
      value: "",
      discount: "",
      juros: "",
    };
    setVehicleExpenseRows((prev) => [...prev, row]);
  }

  function updateVehicleExpenseRow(id: number, patch: Partial<ClinicTx>) {
    setVehicleExpenseRows((prev) => prev.map((row) => (
      row.id === id ? { ...row, ...patch, type: "Despesa" } : row
    )));
  }

  function removeVehicleExpenseRow(id: number) {
    setVehicleExpenseRows((prev) => prev.filter((row) => row.id !== id));
  }

  function addMealExpenseRow() {
    const row: ClinicTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      description: "",
      category: "Gastos diversos",
      type: "Despesa",
      value: "",
      discount: "",
      juros: "",
    };
    setMealExpenseRows((prev) => [...prev, row]);
  }

  function updateMealExpenseRow(id: number, patch: Partial<ClinicTx>) {
    setMealExpenseRows((prev) => prev.map((row) => (
      row.id === id ? { ...row, ...patch, type: "Despesa" } : row
    )));
  }

  function removeMealExpenseRow(id: number) {
    setMealExpenseRows((prev) => prev.filter((row) => row.id !== id));
  }

  function updateExtraExpenseRow(id: number, patch: Partial<ClinicTx>) {
    setExtraExpenseRows((prev) => prev.map((row) => (
      row.id === id ? { ...row, ...patch, type: "Despesa" } : row
    )));
  }

  function addExtraExpenseRow() {
    const row: ClinicTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      date: `${month}-${String(today.getDate()).padStart(2, "0")}`,
      description: "Outra despesa",
      category: "Gastos diversos",
      type: "Despesa",
      value: "",
      discount: "",
      juros: "",
      paid: false,
    };
    setExtraExpenseRows((prev) => [...prev, row]);
  }

  function removeExtraExpenseRow(id: number) {
    setExtraExpenseRows((prev) => prev.filter((row) => row.id !== id));
  }

  function updateSecondaryRow(id: number, patch: Partial<SecondaryMonthlyTx>) {
    setPersonalSecondaryRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function markSecondaryPendingRow(id: number) {
    setSecondaryPendingRowIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function releaseSecondaryPendingRow(id: number) {
    setSecondaryPendingRowIds((prev) => prev.filter((pendingId) => pendingId !== id));
  }

  function addSecondaryRow() {
    const row: SecondaryMonthlyTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      product: "",
      amount: "",
      installmentCount: "",
      startMonth: "",
      jan25: "",
      fev25: "",
      mar25: "",
      abr25: "",
      mai25: "",
      jun25: "",
      jul25: "",
      ago25: "",
      set25: "",
      out25: "",
      nov25: "",
      dez25: "",
      jan26: "",
      fev26: "",
      mar26: "",
      abr26: "",
      mai26: "",
      jun26: "",
      jul26: "",
      ago26: "",
      set26: "",
      out26: "",
      nov26: "",
      dez26: "",
      jan27: "",
      fev27: "",
      mar27: "",
      abr27: "",
      mai27: "",
      jun27: "",
    };
    setPersonalSecondaryRows((prev) => [...prev, row]);
    markSecondaryPendingRow(row.id);
    setSecondaryEditId(row.id);
  }

  function removeSecondaryRow(id: number) {
    setPersonalSecondaryRows((prev) => prev.filter((r) => r.id !== id));
    releaseSecondaryPendingRow(id);
    if (secondaryEditId === id) setSecondaryEditId(null);
  }

  function updateTertiaryRow(id: number, patch: Partial<SecondaryMonthlyTx>) {
    setPersonalTertiaryRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function markTertiaryPendingRow(id: number) {
    setTertiaryPendingRowIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }

  function releaseTertiaryPendingRow(id: number) {
    setTertiaryPendingRowIds((prev) => prev.filter((pendingId) => pendingId !== id));
  }

  function addTertiaryRow() {
    const row: SecondaryMonthlyTx = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      product: "",
      amount: "",
      installmentCount: "",
      startMonth: "",
      jan25: "",
      fev25: "",
      mar25: "",
      abr25: "",
      mai25: "",
      jun25: "",
      jul25: "",
      ago25: "",
      set25: "",
      out25: "",
      nov25: "",
      dez25: "",
      jan26: "",
      fev26: "",
      mar26: "",
      abr26: "",
      mai26: "",
      jun26: "",
      jul26: "",
      ago26: "",
      set26: "",
      out26: "",
      nov26: "",
      dez26: "",
      jan27: "",
      fev27: "",
      mar27: "",
      abr27: "",
      mai27: "",
      jun27: "",
    };
    setPersonalTertiaryRows((prev) => [...prev, row]);
    markTertiaryPendingRow(row.id);
    setTertiaryEditId(row.id);
  }

  function removeTertiaryRow(id: number) {
    setPersonalTertiaryRows((prev) => prev.filter((r) => r.id !== id));
    releaseTertiaryPendingRow(id);
    if (tertiaryEditId === id) setTertiaryEditId(null);
  }

  type InstallmentDistributionOptions = {
    strategy?: "fromTotal" | "fromInstallment";
    startMonth?: (typeof secondaryMonthKeys)[number];
    amount?: string;
    installmentValue?: string;
  };

  function computeInstallmentDistributionRow(
    row: SecondaryMonthlyTx,
    options?: InstallmentDistributionOptions,
  ) {
    const parsedCount = Number.parseInt(row.installmentCount, 10);
    if (Number.isNaN(parsedCount) || parsedCount <= 0) return row;

    const count = Math.min(parsedCount, secondaryMonthKeys.length);
    const anchorMonth = options?.startMonth ?? ((secondaryMonthKeys as readonly string[]).includes(row.startMonth) ? row.startMonth as (typeof secondaryMonthKeys)[number] : undefined);
    if (!anchorMonth) return row;

    const startIndex = secondaryMonthKeys.indexOf(anchorMonth);
    const distributedCount = Math.min(count, secondaryMonthKeys.length - startIndex);
    if (distributedCount <= 0) return { ...row, startMonth: anchorMonth };

    const next: SecondaryMonthlyTx = {
      ...row,
      installmentCount: String(count),
      startMonth: anchorMonth,
    };

    secondaryMonthKeys.forEach((monthKey) => {
      next[monthKey] = "";
    });

    const directInstallmentInput = toAccountingInput(options?.installmentValue ?? "");
    const monthInstallmentInput = toAccountingInput(row[anchorMonth]);
    const installmentInputBasis = directInstallmentInput || monthInstallmentInput;
    const strategy = options?.strategy ?? (parseBRL(installmentInputBasis) > 0 ? "fromInstallment" : "fromTotal");
    if (strategy === "fromInstallment") {
      const installmentInput = installmentInputBasis;
      const installmentCents = brlInputToCents(installmentInput);
      if (installmentCents <= 0) return next;

      const totalCents = installmentCents * count;
      for (let idx = 0; idx < distributedCount; idx += 1) {
        next[secondaryMonthKeys[startIndex + idx]] = centsToBrlInput(installmentCents);
      }

      next.amount = centsToBrlInput(totalCents);
      return next;
    }

    const amountInput = toAccountingInput(options?.amount ?? row.amount);
    const totalCents = brlInputToCents(amountInput);
    if (totalCents <= 0) return next;

    const slices = splitCents(totalCents, count);
    for (let idx = 0; idx < distributedCount; idx += 1) {
      next[secondaryMonthKeys[startIndex + idx]] = centsToBrlInput(slices[idx] ?? 0);
    }

    next.amount = centsToBrlInput(totalCents);

    return next;
  }

  function applyInstallmentDistribution(
    rowId: number,
    options?: InstallmentDistributionOptions,
  ) {
    setPersonalSecondaryRows((prev) => prev.map((row) => (
      row.id === rowId ? computeInstallmentDistributionRow(row, options) : row
    )));
  }

  function applyTertiaryInstallmentDistribution(
    rowId: number,
    options?: InstallmentDistributionOptions,
  ) {
    setPersonalTertiaryRows((prev) => prev.map((row) => (
      row.id === rowId ? computeInstallmentDistributionRow(row, options) : row
    )));
  }

  const activeFinanceRows = rows.filter((row) => row.transactionStatus !== "canceled" && row.transactionStatus !== "missed");
  const monthlySummary = summarizeClinicTransactions(activeFinanceRows);
  const receitas = monthlySummary.revenue;
  const despesas = monthlySummary.expenses;
  const saldo = receitas - despesas;
  const [selectedYear, selectedMonth] = month.split("-").map(Number);
  const agendaHolidayDates = clinicAgendaEvents
    .filter((event) => event.status !== "cancelled" && event.status !== "canceled" && /feriado|fechad[oa]|sem expediente/i.test(event.title))
    .map((event) => event.start.slice(0, 10));
  const selectedWorkdays = clinicBusinessDays(selectedYear, selectedMonth - 1, agendaHolidayDates);
  function updateGoalInput(rawValue: string, isFormatted = false) {
    const value = isFormatted ? rawValue : sanitizeCurrencyInput(rawValue);
    setGoalInputs({ monthly: value });
    setGoalSaveMessage("");
  }
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  const historicalServiceNames = useMemo(() => [...new Set([
    ...protocols.map((protocol) => protocol.name),
    ...financeCatalog.map((item) => item.name),
  ])], [financeCatalog, protocols]);
  const historicalClientSummary = useMemo(
    () => summarizeHistoricalClientVisits(
      historicalAgendaEvents,
      calendarCurrentMonthKey,
      today,
      historicalServiceNames,
      historicalClientTransactions,
    ),
    [calendarCurrentMonthKey, historicalAgendaEvents, historicalClientTransactions, historicalServiceNames, today],
  );
  const salesTimingSummary = useMemo(
    () => summarizeClinicSalesTiming(salesHistoryRows, clinicLocalDateString(today)),
    [salesHistoryRows, today],
  );
  const isCurrentMonth = month === currentMonthKey;
  const elapsedWorkdays = isCurrentMonth
    ? selectedWorkdays.filter((date) => date <= todayDate).length
    : month < currentMonthKey ? selectedWorkdays.length : 0;
  const remainingWorkdays = isCurrentMonth
    ? selectedWorkdays.filter((date) => date >= todayDate).length
    : 0;
  const monthlyGoal = monthlyGoalsByMonth[month] ?? 20000;
  const dailyGoal = selectedWorkdays.length > 0 ? monthlyGoal / selectedWorkdays.length : null;
  const revenueRows = activeFinanceRows.filter((row) => row.type === "Receita" && parseBRL(row.value) > 0);
  const averageTicket = monthlySummary.averageTicket;
  const monthlyProjection = isCurrentMonth && elapsedWorkdays > 0
    ? receitas / elapsedWorkdays * selectedWorkdays.length
    : month < currentMonthKey ? receitas : null;
  const requiredPerWorkday = remainingWorkdays > 0
    ? Math.max(0, monthlyGoal - receitas) / remainingWorkdays
    : null;
  const previousActiveRows = previousMonthRows.filter((row) => row.transactionStatus !== "canceled" && row.transactionStatus !== "missed");
  const previousSummary = summarizeClinicTransactions(previousActiveRows);
  const previousRevenue = previousSummary.revenue;
  const previousExpenses = previousSummary.expenses;
  const hasPreviousMonthActivity = previousActiveRows.some((row) => parseBRL(row.value) > 0);
  const revenueChange = hasPreviousMonthActivity && previousRevenue > 0 ? (receitas - previousRevenue) / previousRevenue * 100 : null;
  const expenseChange = hasPreviousMonthActivity && previousExpenses > 0 ? (despesas - previousExpenses) / previousExpenses * 100 : null;
  const rankedRevenueCategories = summarizeClinicRevenueByService(revenueRows, financeCatalog);
  const expensesByCategory = activeFinanceRows
    .filter((row) => row.type === "Despesa" && parseBRL(row.value) > 0)
    .reduce((groups, row) => {
      const amount = Math.max(0, parseBRL(row.value) - parseBRL(row.discount ?? "") + parseBRL(row.juros ?? ""));
      groups.set(row.category, (groups.get(row.category) ?? 0) + amount);
      return groups;
    }, new Map<string, number>());
  const rankedExpenseCategories = [...expensesByCategory.entries()].sort((a, b) => b[1] - a[1]);
  const financeAlerts = [
    ...(isCurrentMonth && monthlyProjection !== null && monthlyGoal > 0 && monthlyProjection < monthlyGoal
      ? ["A projeção de faturamento está abaixo da meta mensal; a projeção é uma estimativa do ritmo atual."]
      : []),
    ...(expenseChange !== null && expenseChange > 0
      ? [`As despesas cresceram ${expenseChange.toFixed(1)}% em relação ao mês anterior.${isCurrentMonth ? " O mês atual está incompleto." : ""}`]
      : []),
    ...(!hasPreviousMonthActivity && !previousMonthError
      ? ["Sem lançamentos válidos no mês anterior; comparações não calculadas."]
      : []),
  ];
  const nonEssentialTotal = nonEssentialRows.reduce((sum, row) => sum + parseBRL(row.value), 0);
  const orderedRows = useMemo(() => {
    const indexById = new Map<number, number>(rows.map((row, index) => [row.id, index]));
    return [...rows].sort((a, b) => {
      const aPending = pendingRowIds.includes(a.id);
      const bPending = pendingRowIds.includes(b.id);
      if (aPending && !bPending) return 1;
      if (!aPending && bPending) return -1;
      if (aPending && bPending) {
        return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
      }
      return a.date.localeCompare(b.date) || a.id - b.id;
    });
  }, [pendingRowIds, rows]);
  const orderedNonEssentialRows = useMemo(() => {
    const indexById = new Map<number, number>(nonEssentialRows.map((row, index) => [row.id, index]));
    return [...nonEssentialRows].sort((a, b) => {
      const aPending = nonEssentialPendingRowIds.includes(a.id);
      const bPending = nonEssentialPendingRowIds.includes(b.id);
      if (aPending && !bPending) return 1;
      if (!aPending && bPending) return -1;
      if (aPending && bPending) {
        return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
      }
      return a.date.localeCompare(b.date) || a.id - b.id;
    });
  }, [nonEssentialPendingRowIds, nonEssentialRows]);
  const orderedVehicleExpenseRows = useMemo(() => (
    [...vehicleExpenseRows].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  ), [vehicleExpenseRows]);
  const vehicleExpenseTotal = vehicleExpenseRows.reduce((sum, row) => sum + parseBRL(row.value), 0);
  const orderedMealExpenseRows = useMemo(() => (
    [...mealExpenseRows].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
  ), [mealExpenseRows]);
  const mealExpenseTotal = mealExpenseRows.reduce((sum, row) => sum + parseBRL(row.value), 0);
  const orderedExtraExpenseRows = useMemo(() => (
    [...extraExpenseRows].sort((a, b) => a.id - b.id)
  ), [extraExpenseRows]);
  const extraExpenseTotal = extraExpenseRows.reduce((sum, row) => sum + parseBRL(row.value), 0);

  const incomeRows = isPersonal ? orderedRows.filter((row) => row.type === "Receita") : [];
  const essentialRows = isPersonal ? orderedRows.filter((row) => row.type === "Despesa") : orderedRows;
  const essentialTotal = essentialRows.reduce((sum, row) => sum + Math.max(0, parseBRL(row.value) - parseBRL(row.discount ?? "") + parseBRL(row.juros ?? "")), 0);

  const secondaryMonthTotals = useMemo(() => {
    return personalSecondaryRows.reduce((acc, row) => {
      secondaryMonthKeys.forEach((monthKey) => {
        acc[monthKey] += parseBRL(row[monthKey]);
      });
      return acc;
    }, {
      jan25: 0,
      fev25: 0,
      mar25: 0,
      abr25: 0,
      mai25: 0,
      jun25: 0,
      jul25: 0,
      ago25: 0,
      set25: 0,
      out25: 0,
      nov25: 0,
      dez25: 0,
      jan26: 0,
      fev26: 0,
      mar26: 0,
      abr26: 0,
      mai26: 0,
      jun26: 0,
      jul26: 0,
      ago26: 0,
      set26: 0,
      out26: 0,
      nov26: 0,
      dez26: 0,
      jan27: 0,
      fev27: 0,
      mar27: 0,
      abr27: 0,
      mai27: 0,
      jun27: 0,
    } as Record<(typeof secondaryMonthKeys)[number], number>);
  }, [personalSecondaryRows, secondaryMonthKeys]);
  const secondaryAmountTotal = useMemo(() => (
    personalSecondaryRows.reduce((sum, row) => sum + parseBRL(row.amount), 0)
  ), [personalSecondaryRows]);
  const tertiaryMonthTotals = useMemo(() => {
    return personalTertiaryRows.reduce((acc, row) => {
      secondaryMonthKeys.forEach((monthKey) => {
        acc[monthKey] += parseBRL(row[monthKey]);
      });
      return acc;
    }, {
      jan25: 0,
      fev25: 0,
      mar25: 0,
      abr25: 0,
      mai25: 0,
      jun25: 0,
      jul25: 0,
      ago25: 0,
      set25: 0,
      out25: 0,
      nov25: 0,
      dez25: 0,
      jan26: 0,
      fev26: 0,
      mar26: 0,
      abr26: 0,
      mai26: 0,
      jun26: 0,
      jul26: 0,
      ago26: 0,
      set26: 0,
      out26: 0,
      nov26: 0,
      dez26: 0,
      jan27: 0,
      fev27: 0,
      mar27: 0,
      abr27: 0,
      mai27: 0,
      jun27: 0,
    } as Record<(typeof secondaryMonthKeys)[number], number>);
  }, [personalTertiaryRows, secondaryMonthKeys]);
  const tertiaryAmountTotal = useMemo(() => (
    personalTertiaryRows.reduce((sum, row) => sum + parseBRL(row.amount), 0)
  ), [personalTertiaryRows]);
  const orderedSecondaryRows = useMemo(() => {
    const indexById = new Map<number, number>(personalSecondaryRows.map((row, index) => [row.id, index]));
    return [...personalSecondaryRows].sort((a, b) => {
      const aPending = secondaryPendingRowIds.includes(a.id);
      const bPending = secondaryPendingRowIds.includes(b.id);
      if (aPending && !bPending) return 1;
      if (!aPending && bPending) return -1;
      if (aPending && bPending) {
          return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
      }
      return a.product.localeCompare(b.product) || a.id - b.id;
    });
  }, [personalSecondaryRows, secondaryPendingRowIds]);
  const orderedTertiaryRows = useMemo(() => {
    const indexById = new Map<number, number>(personalTertiaryRows.map((row, index) => [row.id, index]));
    return [...personalTertiaryRows].sort((a, b) => {
      const aPending = tertiaryPendingRowIds.includes(a.id);
      const bPending = tertiaryPendingRowIds.includes(b.id);
      if (aPending && !bPending) return 1;
      if (!aPending && bPending) return -1;
      if (aPending && bPending) {
        return (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0);
      }
      return a.product.localeCompare(b.product) || a.id - b.id;
    });
  }, [personalTertiaryRows, tertiaryPendingRowIds]);

  const cellCls = "border-r border-[#e8d9be] px-3 py-2 text-sm";
  const inputCls = "w-full bg-transparent outline-none text-sm text-[#2d2016] placeholder-[#b8a68a] focus:bg-[#fffdf7]";
  const colGrid = "grid-cols-[110px_130px_minmax(250px,1fr)_90px_100px_90px_90px_36px]";
  const essentialGrid = isPersonal ? "grid-cols-[130px_1fr_140px_76px_36px]" : colGrid;
  const activeFinanceCategories = financeCategories.filter((category) => category.is_active);
  const availableClinicCategories = activeFinanceCategories.length
    ? activeFinanceCategories.map((category) => category.name)
    : categories.length ? categories : TX_CATEGORIES;
  const clinicCategoriesForType = (type: ClinicTxType) => (
    categoriesForTransactionType(availableClinicCategories, type, activeFinanceCategories)
  );
  const expenseDescriptionOptions = Array.from(new Map([
    ...clinicCategoriesForType("Despesa").map((category) => [
      `${category.toLocaleLowerCase("pt-BR")}:${category.toLocaleLowerCase("pt-BR")}`,
      { description: category, category },
    ] as const),
    ...[...rows, ...salesHistoryRows]
      .filter((row) => row.type === "Despesa" && row.description.trim())
      .map((row) => [
        `${row.category.toLocaleLowerCase("pt-BR")}:${row.description.trim().toLocaleLowerCase("pt-BR")}`,
        { description: row.description.trim(), category: row.category },
      ] as const),
  ]).values());
  const secondaryColGrid = "grid-cols-[1fr_110px_110px_120px_repeat(30,minmax(72px,1fr))_36px]";
  const secondaryGridRowCls = `${secondaryColGrid} min-w-[2900px]`;

  return (
    <div className="flex flex-col gap-6">
      {/* Título */}
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="flex items-center justify-center gap-3">
          <span className="text-[#b7802c]">✦</span>
          <h2 className="text-2xl font-bold text-[#38291f]">{panelTitle}</h2>
          <span className="text-[#b7802c]">✦</span>
        </div>
        <div className="flex w-full flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditId(null);
              setShowProtocolModal(true);
              if (!hasFinanceCatalogSchema) {
                setFinanceError("O preço único do cadastro legado não será aplicado automaticamente às vendas. A seleção de preço por máquina só fica disponível após a migration aditiva.");
              }
            }}
            className="flex items-center gap-1.5 rounded-full border border-[#e0cdb0] bg-white px-4 py-2 text-sm font-semibold text-[#7a5620] transition hover:bg-[#fef7eb]"
          >
            <Plus className="size-4" /> {hasFinanceCatalogSchema ? "Protocolos legados" : "Protocolos e produtos"}
          </button>
          <button
            type="button"
            onClick={() => { setEditId(null); setShowCatModal(true); }}
            className="flex items-center gap-1.5 rounded-full border border-[#e0cdb0] bg-white px-4 py-2 text-sm font-semibold text-[#7a5620] transition hover:bg-[#fef7eb]"
          >
            <Plus className="size-4" /> Despesas
          </button>
          {!isPersonal && hasFinanceCatalogSchema && (
            <button
              type="button"
              onClick={() => { setEditId(null); setShowFinanceCatalogModal(true); }}
              className="flex items-center gap-1.5 rounded-full border border-[#d0a253] bg-[#fff9f0] px-4 py-2 text-sm font-semibold text-[#7a5620] transition hover:bg-[#fef7eb]"
            >
              <Tag className="size-4" /> Serviços e preços
            </button>
          )}
          <button
            type="button"
            onClick={handleExportMonthlyPdf}
            className="flex items-center gap-1.5 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-4 py-2 text-sm font-semibold text-[#2a1a06] shadow-[0_10px_30px_rgba(183,126,47,0.28)] transition hover:brightness-105"
          >
            Exportar PDF
          </button>
          <input
            type="month" value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-2xl border border-[#e0cdb0] bg-white px-4 py-2 text-sm text-[#2d2016] outline-none focus:border-[#b7802c]"
          />
        </div>
      </div>

      {!isPersonal && financeError && (
        <div role="alert" className="rounded-2xl border border-[#f2d1cb] bg-[#fff5f3] px-4 py-3 text-sm text-[#a14b3d]">
          {financeError}
        </div>
      )}
      {!isPersonal && !hasFinanceCatalogSchema && (
        <div role="status" className="rounded-2xl border border-[#ead8b8] bg-[#fff9f0] px-4 py-3 text-sm text-[#7a5620]">
          O catálogo por máquina ainda não está disponível nesta base. Protocolos antigos não preenchem mais valores automaticamente; o preço deve ser informado manualmente até a migration aprovada ser aplicada.
        </div>
      )}

      {!isPersonal && (
        <section className="order-1 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "Faturamento do mês", value: fmtBRL(receitas), tone: "text-[#287a4b]", detail: revenueChange === null ? "Comparativo indisponível" : `${revenueChange >= 0 ? "+" : ""}${revenueChange.toFixed(1)}% vs. mês anterior${isCurrentMonth ? " · mês parcial" : ""}` },
            { label: "Despesas do mês", value: fmtBRL(despesas), tone: "text-[#b64c3c]", detail: expenseChange === null ? "Comparativo indisponível" : `${expenseChange >= 0 ? "+" : ""}${expenseChange.toFixed(1)}% vs. mês anterior${isCurrentMonth ? " · mês parcial" : ""}` },
            { label: "Saldo financeiro", value: fmtBRL(saldo), tone: saldo >= 0 ? "text-[#287a4b]" : "text-[#b64c3c]", detail: "Receitas menos despesas registradas" },
            { label: "Ticket médio por venda", value: averageTicket === null ? "Não calculado" : fmtBRL(averageTicket), tone: "text-[#493426]", detail: `${monthlySummary.revenueCount} lançamento(s) de receita; não representa clientes únicas` },
          ].map((card) => (
            <article key={card.label} className="rounded-2xl border border-[#eadbc4] bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#90775b]">{card.label}</p>
              <p className={`mt-2 text-xl font-bold ${card.tone}`}>{card.value}</p>
              <p className="mt-1 text-xs text-[#8b7864]">{card.detail}</p>
            </article>
          ))}
        </section>
      )}

      {!isPersonal && (
        <section className="order-3 space-y-5">
          {financeAlerts.length > 0 && (
            <div role="status" className="rounded-xl border border-[#ead8b8] bg-[#fff9f0] p-4">
              <p className="text-sm font-semibold text-[#76592e]">Alertas do período</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#765f48]">{financeAlerts.map((alert) => <li key={alert}>{alert}</li>)}</ul>
            </div>
          )}

          <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
            <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-[#493426]">Meta de faturamento</h3>
                  <p className="mt-1 text-xs text-[#8b7864]">Progresso calculado dos lançamentos do período selecionado.</p>
                </div>
                <span className="rounded-full bg-[#fff9f0] px-3 py-1 text-xs font-medium text-[#76592e]">
                  {monthlyGoal > 0 ? `${Math.min(100, receitas / monthlyGoal * 100).toFixed(1)}% atingido` : "Meta não definida"}
                </span>
              </div>
              <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-[#f1e8dc]">
                <div className="h-full rounded-full bg-[#c99746] transition-all" style={{ width: `${monthlyGoal > 0 ? Math.min(100, receitas / monthlyGoal * 100) : 0}%` }} />
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-[#765f48]">
                <span>Faturado: <strong>{fmtBRL(receitas)}</strong></span>
                <span>Falta: <strong>{fmtBRL(Math.max(0, monthlyGoal - receitas))}</strong></span>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-[#fff9f0] p-3">
                  <p className="text-xs text-[#8b7864]">Média necessária por dia de funcionamento</p>
                  <p className="mt-1 font-semibold text-[#493426]">{requiredPerWorkday === null ? "Não calculado" : fmtBRL(requiredPerWorkday)}</p>
                </div>
                <div className="rounded-xl bg-[#fff9f0] p-3">
                  <p className="text-xs text-[#8b7864]">Projeção de fechamento — estimativa</p>
                  <p className="mt-1 font-semibold text-[#493426]">{monthlyProjection === null ? "Não calculado" : fmtBRL(monthlyProjection)}</p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#8b7864]">
                Considera funcionamento de terça a sábado, excluindo feriados. Meta média por dia do mês: {dailyGoal === null ? "não calculada" : fmtBRL(dailyGoal)}. {isCurrentMonth ? `Mês parcial: ${elapsedWorkdays} de ${selectedWorkdays.length} dias de funcionamento considerados.` : "A projeção de meses encerrados corresponde ao total registrado."}
              </p>
              <form onSubmit={(event) => void saveFinanceGoals(event)} className="mt-4 grid gap-2 border-t border-[#f0e7dc] pt-4 sm:grid-cols-[1fr_auto]">
                <label className="grid gap-1 text-xs text-[#765f48]">
                  Meta de faturamento · {monthLabel}
                  <span className="flex items-center rounded-lg border border-[#e6d6bf] px-3 text-sm text-[#493426]">
                    <span>R$</span>
                    <input aria-label={`Meta de faturamento para ${monthLabel}`} value={goalInputs.monthly} onChange={(event) => updateGoalInput(event.target.value)} onBlur={(event) => updateGoalInput(toAccountingInput(event.target.value), true)} inputMode="decimal" className="min-w-0 flex-1 bg-transparent px-2 py-2 outline-none" />
                  </span>
                </label>
                <button type="submit" disabled={savingGoals || loadingGoals} className="self-end rounded-lg bg-[#493426] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
                  {loadingGoals ? "Carregando..." : savingGoals ? "Salvando..." : "Salvar metas"}
                </button>
              </form>
              <p aria-live="polite" className="mt-2 min-h-4 text-xs text-[#258342]">{goalSaveMessage}</p>
              <p className="mt-2 text-xs text-[#8b7864]">Defina a meta deste mês e clique em salvar. A meta salva permanece para esse mês até você alterá-la; os cálculos consideram apenas o valor salvo.</p>
              <p className="mt-2 text-xs text-[#a06924]">As metas são salvas no sistema e ficam disponíveis em qualquer computador.</p>
            </section>

            <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-[#493426]">Receitas e despesas</h3>
              <p className="mt-1 text-xs text-[#8b7864]">{monthLabel} · {isCurrentMonth ? "período parcial" : "período selecionado"}</p>
              <div className="mt-5 space-y-4">
                {[
                  { label: "Receitas", amount: receitas, color: "bg-[#36865a]" },
                  { label: "Despesas", amount: despesas, color: "bg-[#bd5b4b]" },
                  { label: "Saldo", amount: Math.abs(saldo), color: saldo >= 0 ? "bg-[#c99746]" : "bg-[#bd5b4b]" },
                ].map((bar) => (
                  <div key={bar.label}>
                    <div className="mb-1 flex justify-between text-sm"><span className="text-[#765f48]">{bar.label}</span><strong className="text-[#493426]">{bar.label === "Saldo" && saldo < 0 ? `−${fmtBRL(bar.amount)}` : fmtBRL(bar.amount)}</strong></div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className={`h-full rounded-full ${bar.color}`} style={{ width: `${Math.min(100, (bar.amount / Math.max(receitas, despesas, Math.abs(saldo), 1)) * 100)}%` }} /></div>
                  </div>
                ))}
              </div>
              {previousMonthError ? (
                <p className="mt-4 text-xs text-[#a14b3d]">Comparação indisponível: {previousMonthError}</p>
              ) : hasPreviousMonthActivity ? (
                <p className="mt-4 text-xs text-[#8b7864]">Variação vs. mês anterior: receita {revenueChange === null ? "não comparável" : `${revenueChange >= 0 ? "+" : ""}${revenueChange.toFixed(1)}%`}; despesas {expenseChange === null ? "não comparáveis" : `${expenseChange >= 0 ? "+" : ""}${expenseChange.toFixed(1)}%`}.{isCurrentMonth ? " O mês atual está incompleto; compare com cautela." : ""}</p>
              ) : (
                <p className="mt-4 text-xs text-[#8b7864]">Sem lançamentos válidos no mês anterior para comparação.</p>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff6e8] text-[#b7802c]"><TowerControl className="size-5" aria-hidden="true" /></span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#b7802c]">Planejamento diário e semanal</p>
                <h3 className="mt-1 text-lg font-semibold text-[#493426]">Padrões de venda</h3>
                <p className="mt-1 text-xs text-[#8b7864]">Médias calculadas pelos lançamentos de receita de todos os meses. A comparação por dia da semana considera terça a sábado e inclui dias sem venda.</p>
              </div>
            </div>
            {salesHistoryLoading ? (
              <p className="mt-5 text-sm text-[#8b7864]">Carregando histórico de vendas...</p>
            ) : salesHistoryError ? (
              <p role="alert" className="mt-5 rounded-xl border border-[#f2d1cb] bg-[#fff5f3] p-3 text-sm text-[#a14b3d]">{salesHistoryError}</p>
            ) : !salesTimingSummary.hasSalesData ? (
              <p className="mt-5 text-sm text-[#8b7864]">Ainda não há lançamentos de receita para calcular as médias.</p>
            ) : (
              <>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <article className="rounded-xl border border-[#d6e8d8] bg-[#f2f8f1] p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[#477252]"><TrendingUp className="size-4" aria-hidden="true" /> Dia que mais vende</p>
                    <p className="mt-1 font-semibold text-[#315b3b]">{salesTimingSummary.bestWeekday ?? "Não calculado"}</p>
                    {salesTimingSummary.bestWeekday && <p className="mt-1 text-xs text-[#477252]">{fmtBRL(salesTimingSummary.weekdayAverages.find((day) => day.label === salesTimingSummary.bestWeekday)?.amount ?? 0)} por dia</p>}
                  </article>
                  <article className="rounded-xl border border-[#f0d7d1] bg-[#fff5f2] p-3">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[#a25345]"><TrendingDown className="size-4" aria-hidden="true" /> Dia que menos vende</p>
                    <p className="mt-1 font-semibold text-[#843f35]">{salesTimingSummary.worstWeekday ?? "Não calculado"}</p>
                    {salesTimingSummary.worstWeekday && <p className="mt-1 text-xs text-[#a25345]">{fmtBRL(salesTimingSummary.weekdayAverages.find((day) => day.label === salesTimingSummary.worstWeekday)?.amount ?? 0)} por dia</p>}
                  </article>
                  <article className="rounded-xl bg-[#fff9f0] p-3">
                    <p className="text-xs text-[#8b7864]">Começo do mês · dias 1 a 15</p>
                    <p className="mt-1 font-semibold text-[#493426]">{salesTimingSummary.beginningDailyAverage === null ? "Não calculado" : `${fmtBRL(salesTimingSummary.beginningDailyAverage)} por dia`}</p>
                  </article>
                  <article className="rounded-xl bg-[#fff9f0] p-3">
                    <p className="text-xs text-[#8b7864]">Fim do mês · dia 16 em diante</p>
                    <p className="mt-1 font-semibold text-[#493426]">{salesTimingSummary.endingDailyAverage === null ? "Não calculado" : `${fmtBRL(salesTimingSummary.endingDailyAverage)} por dia`}</p>
                    <p className="mt-1 text-xs text-[#765f48]">{salesTimingSummary.monthTrend === "beginning" ? "Vendas melhores no começo" : salesTimingSummary.monthTrend === "ending" ? "Vendas melhores no fim" : salesTimingSummary.monthTrend === "balanced" ? "Médias equilibradas" : "Comparação depende de mês completo"}</p>
                  </article>
                </div>
                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <div>
                    <h4 className="mb-3 text-sm font-semibold text-[#493426]">Média diária por dia da semana</h4>
                    <div className="space-y-2">
                      {salesTimingSummary.weekdayAverages.map((day) => {
                        const max = Math.max(...salesTimingSummary.weekdayAverages.map((entry) => entry.amount), 1);
                        const isBest = day.label === salesTimingSummary.bestWeekday;
                        const isWorst = day.label === salesTimingSummary.worstWeekday;
                        return (
                          <div key={day.label} className={`rounded-lg px-2 py-1 ${isBest ? "bg-[#f2f8f1]" : isWorst ? "bg-[#fff5f2]" : ""}`}>
                            <div className="flex justify-between gap-2 text-xs">
                              <span className={isBest ? "font-semibold text-[#315b3b]" : isWorst ? "font-semibold text-[#843f35]" : "text-[#765f48]"}>{day.label}{isBest ? " · maior" : isWorst ? " · menor" : ""}</span>
                              <strong className={isBest ? "text-[#315b3b]" : isWorst ? "text-[#843f35]" : "text-[#493426]"}>{fmtBRL(day.amount)}</strong>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-[#f1e8dc]"><div className={`h-full rounded-full ${isBest ? "bg-[#5a9467]" : isWorst ? "bg-[#c66c5b]" : "bg-[#c99746]"}`} style={{ width: `${day.amount / max * 100}%` }} /></div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <h4 className="mb-3 text-sm font-semibold text-[#493426]">Média semanal estimada por semana do mês</h4>
                    <div className="space-y-2">
                      {salesTimingSummary.weekAverages.map((week) => {
                        const max = Math.max(...salesTimingSummary.weekAverages.map((entry) => entry.amount), 1);
                        return (
                          <div key={week.label}>
                            <div className="flex justify-between gap-2 text-xs"><span className="text-[#765f48]">{week.label}</span><strong className="text-[#493426]">{fmtBRL(week.amount)}</strong></div>
                            <div className="mt-1 h-1.5 rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#bd8a45]" style={{ width: `${week.amount / max * 100}%` }} /></div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <p className="mt-4 text-[11px] leading-5 text-[#8b7864]">A comparação por dia da semana exclui domingos e segundas-feiras e considera dias sem venda, com base nos lançamentos até hoje. As médias semanais e a comparação entre começo e fim do mês consideram os lançamentos de todos os dias; esta última usa {salesTimingSummary.monthsCount} mês(es) completo(s). Semanas do mês: dias 1–7, 8–14, 15–21, 22–28 e 29 até o fim do mês.</p>
              </>
            )}
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-[#493426]">Produtos e serviços por faturamento</h3>
              <p className="mt-1 text-xs text-[#8b7864]">Quantidade de lançamentos com valor preenchido por protocolo ou serviço no período selecionado.</p>
              {rankedRevenueCategories.length ? (
                <div className="mt-4 space-y-3">
                  {rankedRevenueCategories.slice(0, 8).map((item) => (
                    <div key={item.label}>
                      <div className="flex flex-wrap justify-between gap-2 text-sm">
                        <span className="font-medium text-[#493426]">{item.label} <span className="text-xs font-normal text-[#8b7864]">· {item.count} lançamento(s) com valor</span></span>
                        <span className="text-right text-[#493426]">{fmtBRL(item.amount)} <span className="text-xs text-[#8b7864]">{receitas > 0 ? `${(item.amount / receitas * 100).toFixed(1)}%` : "—"}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#c99746]" style={{ width: `${receitas > 0 ? item.amount / receitas * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-[#8b7864]">Dados indisponíveis para o período.</p>}
              <p className="mt-3 text-xs text-[#8b7864]">Custos totais e margem não calculados: o histórico não informa quantidade por venda de forma suficiente.</p>
            </section>

            <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-[#493426]">Despesas por categoria</h3>
              {rankedExpenseCategories.length ? (
                <div className="mt-4 space-y-3">
                  {rankedExpenseCategories.slice(0, 8).map(([category, amount]) => (
                    <div key={category}>
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="font-medium text-[#493426]">{category}</span>
                        <span className="text-[#493426]">{fmtBRL(amount)} <span className="text-xs text-[#8b7864]">{despesas > 0 ? `${(amount / despesas * 100).toFixed(1)}%` : "—"}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#bd5b4b]" style={{ width: `${despesas > 0 ? amount / despesas * 100 : 0}%` }} /></div>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-4 text-sm text-[#8b7864]">Nenhuma despesa registrada no período.</p>}
            </section>
          </div>

          <section className="rounded-2xl border border-[#eadbc4] bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#493426]">Histórico de clientes e visitas</h3>
                <p className="mt-1 text-xs text-[#8b7864]">Agenda de todos os meses anteriores ao atual. O gasto só é associado quando data e serviço permitem uma correspondência sem ambiguidade.</p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-[#fff9f0] px-3 py-1 text-[#76592e]">{historicalClientSummary.identifiedClients} clientes identificadas</span>
                <span className="rounded-full bg-[#fff9f0] px-3 py-1 text-[#76592e]">{historicalClientSummary.visitCount} visitas</span>
                <span className="rounded-full bg-[#fff9f0] px-3 py-1 text-[#76592e]">{historicalClientSummary.returningClients} clientes com retorno</span>
              </div>
            </div>
            {historicalAgendaLoading || historicalTransactionsLoading ? (
              <p className="mt-4 text-sm text-[#8b7864]">Carregando agenda e lançamentos históricos...</p>
            ) : historicalAgendaError || historicalTransactionsError ? (
              <p role="alert" className="mt-4 rounded-xl border border-[#f2d1cb] bg-[#fff5f3] p-3 text-sm text-[#a14b3d]">
                {historicalAgendaError ?? historicalTransactionsError}
              </p>
            ) : historicalClientSummary.visits.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="border-b border-[#f0e7dc] text-xs uppercase tracking-wide text-[#8b7864]">
                    <tr><th className="py-2 pr-3">Cliente</th><th className="py-2 pr-3">Dia</th><th className="py-2 pr-3">Protocolo/serviço</th><th className="py-2 text-right">Gasto identificado</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#f5eee5]">
                    {historicalClientSummary.visits.map((visit) => (
                      <tr key={visit.id}>
                        <td className="py-2.5 pr-3 font-medium text-[#493426]">{visit.customerName}</td>
                        <td className="py-2.5 pr-3 text-[#765f48]">{new Date(`${visit.date}T12:00:00`).toLocaleDateString("pt-BR")}</td>
                        <td className="py-2.5 pr-3 text-[#765f48]">{visit.serviceName ?? "Serviço não identificado"}</td>
                        <td className="py-2.5 text-right font-medium text-[#493426]">{visit.amount === null ? "Não identificado" : fmtBRL(visit.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#8b7864]">Nenhuma visita anterior com nome de cliente identificável foi encontrada.</p>
            )}
          </section>

        </section>
      )}

      {showNewTransactionModal && !isPersonal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" onClick={() => setShowNewTransactionModal(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <form onSubmit={(event) => { event.preventDefault(); void createClinicTransaction(); }} onClick={(event) => event.stopPropagation()} className="relative w-full max-w-2xl rounded-[1.75rem] border border-[#e4cfab] bg-white p-5 shadow-[0_32px_80px_rgba(56,41,31,0.2)] sm:p-7">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#b7802c]">Novo registro</p><h3 className="mt-1 text-xl font-semibold text-[#38291f]">Adicionar lançamento financeiro</h3></div>
              <button type="button" onClick={() => setShowNewTransactionModal(false)} aria-label="Fechar" className="grid size-8 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2]"><X className="size-4" /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-sm text-[#765f48]">Data<input required type="date" value={newTransaction.date} onChange={(event) => {
                const date = event.target.value;
                const selectedItem = financeCatalog.find((item) => item.id === Number(newTransaction.catalogId));
                const price = selectedItem ? getClinicPriceForDate(financePriceVersions, selectedItem.id, date) : null;
                const priceTotal = price
                  ? price.amount * (selectedItem?.item_type === "service" ? Number(newTransaction.quantity) || 1 : 1)
                  : null;
                setNewTransaction((prev) => ({ ...prev, date, ...(priceTotal !== null ? { value: toAccountingInput(String(priceTotal)) } : {}) }));
                if (newTransaction.catalogId && !price) setFinanceError("Esse produto ou serviço não tem preço vigente nessa data.");
                else setFinanceError(null);
              }} className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]" /></label>
              <label className="grid gap-1 text-sm text-[#765f48]">Tipo<select value={newTransaction.type} onChange={(event) => {
                const type = event.target.value as ClinicTxType;
                const category = clinicCategoriesForType(type)[0];
                setShowDescriptionOptions(false);
                setOtherTransactionDescription("");
                setNewTransaction((prev) => ({
                  ...prev,
                  type,
                  catalogId: "",
                  ...(category ? { category: category as ClinicTxCategory } : {}),
                }));
              }} className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]"><option value="Receita">Receita</option><option value="Despesa">Despesa</option></select></label>
              {newTransaction.type === "Receita" && hasFinanceCatalogSchema && (
                <label className="grid gap-1 text-sm text-[#765f48] sm:col-span-2">Produto ou serviço cadastrado (opcional)
                  <select value={newTransaction.catalogId} onChange={(event) => {
                    const catalogId = event.target.value;
                    const item = financeCatalog.find((entry) => entry.id === Number(catalogId));
                    const price = item ? getClinicPriceForDate(financePriceVersions, item.id, newTransaction.date) : null;
                    setOtherTransactionDescription("");
                    setNewTransaction((prev) => ({
                      ...prev,
                      catalogId,
                      quantity: "1",
                      ...(item ? { description: item.name, category: item.category_name as ClinicTxCategory } : {}),
                      ...(price ? { value: toAccountingInput(String(price.amount)) } : {}),
                    }));
                    if (catalogId && !price) setFinanceError("Esse produto ou serviço não tem preço vigente na data selecionada.");
                    else setFinanceError(null);
                  }} className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]">
                    <option value="">Lançamento manual</option>
                    {financeCatalog.filter((item) => item.is_active && item.regulatory_status === "approved").map((item) => <option key={item.id} value={item.id}>{item.name} · {item.machine_code === "horizontal_sunray" ? "Sunray" : item.machine_code === "vertical_fiorini" ? "Fiorini" : "sem máquina"}</option>)}
                  </select>
                </label>
              )}
              {hasProfitabilitySchema && newTransaction.type === "Receita"
                && financeCatalog.find((item) => item.id === Number(newTransaction.catalogId))?.item_type === "service" && (
                <label className="grid gap-1 text-sm text-[#765f48]">Quantidade de sessões
                  <input required type="number" min="1" step="1" value={newTransaction.quantity}
                    onChange={(event) => {
                      const quantityValue = event.target.value;
                      const quantityNumber = Number(quantityValue);
                      const selectedItem = financeCatalog.find((item) => item.id === Number(newTransaction.catalogId));
                      const selectedPrice = selectedItem
                        ? getClinicPriceForDate(financePriceVersions, selectedItem.id, newTransaction.date)
                        : null;
                      setNewTransaction((prev) => ({
                        ...prev,
                        quantity: quantityValue,
                        ...(Number.isInteger(quantityNumber) && quantityNumber > 0 && selectedPrice
                          ? { value: toAccountingInput(String(selectedPrice.amount * quantityNumber)) }
                          : {}),
                      }));
                    }}
                    className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]" />
                </label>
              )}
              <label className="grid gap-1 text-sm text-[#765f48] sm:col-span-2">Descrição
                <span className="relative flex items-center">
                  <input required value={newTransaction.description} onChange={(event) => {
                    setOtherTransactionDescription("");
                    setNewTransaction((prev) => ({ ...prev, description: event.target.value, catalogId: "" }));
                  }} maxLength={200} className="w-full rounded-lg border border-[#e6d6bf] px-3 py-2 pr-11 text-[#493426]" />
                  <button type="button" aria-label={newTransaction.type === "Receita" ? "Selecionar protocolo ou produto" : "Selecionar despesa"} title={newTransaction.type === "Receita" ? "Selecionar protocolo ou produto" : "Selecionar despesa"} onClick={() => setShowDescriptionOptions((visible) => !visible)} className="absolute right-2 grid size-8 place-items-center rounded-md text-[#7a5620] hover:bg-[#fcf8f2]">
                    <List className="size-4" />
                  </button>
                  {showDescriptionOptions && newTransaction.type === "Receita" && (
                    <span className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#e6d6bf] bg-white p-1 shadow-lg">
                      {protocols.map((protocol, index) => (
                        <button key={`protocol-${index}`} type="button" onClick={() => {
                          setNewTransaction((previous) => ({
                            ...previous,
                            description: protocol.name,
                            catalogId: "",
                            ...(protocol.value.trim() ? { value: toAccountingInput(protocol.value) } : {}),
                          }));
                          setOtherTransactionDescription("");
                          setFinanceError(null);
                          setShowDescriptionOptions(false);
                        }} className="block w-full rounded-md px-3 py-2 text-left text-sm text-[#493426] hover:bg-[#fcf8f2]">
                          {protocol.name}{protocol.value.trim() ? ` · ${fmtBRL(parseBRL(protocol.value))}` : ""}
                        </button>
                      ))}
                      {financeCatalog.filter((item) => item.is_active && item.regulatory_status === "approved").map((item) => {
                        const price = getClinicPriceForDate(financePriceVersions, item.id, newTransaction.date);
                        return (
                          <button key={`catalog-${item.id}`} type="button" onClick={() => {
                            setNewTransaction((previous) => ({
                              ...previous,
                              description: item.name,
                              catalogId: String(item.id),
                              category: item.category_name as ClinicTxCategory,
                              ...(price ? { value: toAccountingInput(String(price.amount)) } : {}),
                            }));
                            setFinanceError(price ? null : "Esse produto ou serviço não tem preço vigente na data selecionada.");
                            setShowDescriptionOptions(false);
                          }} className="block w-full rounded-md px-3 py-2 text-left text-sm text-[#493426] hover:bg-[#fcf8f2]">
                            {item.name} · {item.item_type === "product" ? "Produto" : "Serviço"}{price ? ` · ${fmtBRL(price.amount)}` : " · sem preço vigente"}
                          </button>
                        );
                      })}
                      {!protocols.length && !financeCatalog.some((item) => item.is_active && item.regulatory_status === "approved") && (
                        <span className="block px-3 py-2 text-sm text-[#8b7864]">Nenhum protocolo ou produto cadastrado.</span>
                      )}
                    </span>
                  )}
                  {showDescriptionOptions && newTransaction.type === "Despesa" && (
                    <span className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border border-[#e6d6bf] bg-white p-1 shadow-lg">
                      {expenseDescriptionOptions.map((option) => (
                        <button key={`${option.category}-${option.description}`} type="button" onClick={() => {
                          setNewTransaction((previous) => ({
                            ...previous,
                            description: option.description,
                            category: option.category as ClinicTxCategory,
                            catalogId: "",
                          }));
                          setOtherTransactionDescription("");
                          setFinanceError(null);
                          setShowDescriptionOptions(false);
                        }} className="block w-full rounded-md px-3 py-2 text-left text-sm text-[#493426] hover:bg-[#fcf8f2]">
                          {option.description}{option.description !== option.category ? ` · ${option.category}` : ""}
                        </button>
                      ))}
                      {!expenseDescriptionOptions.length && (
                        <span className="block px-3 py-2 text-sm text-[#8b7864]">Nenhuma despesa cadastrada.</span>
                      )}
                    </span>
                  )}
                </span>
                {newTransaction.description.trim().toLocaleLowerCase("pt-BR") === "outros" && (
                  <input
                    required
                    autoFocus
                    value={otherTransactionDescription}
                    onChange={(event) => setOtherTransactionDescription(event.target.value)}
                    maxLength={200}
                    placeholder={newTransaction.type === "Receita" ? "Descreva do que se trata a receita" : "Descreva do que se trata a despesa"}
                    aria-label={newTransaction.type === "Receita" ? "Descrição da outra receita" : "Descrição da outra despesa"}
                    className="mt-2 w-full rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]"
                  />
                )}
              </label>
              <label className="grid gap-1 text-sm text-[#765f48]">{newTransaction.catalogId && hasProfitabilitySchema ? "Valor total da venda (R$)" : "Valor (R$)"}<input required inputMode="decimal" value={newTransaction.value} onChange={(event) => setNewTransaction((prev) => ({ ...prev, value: sanitizeCurrencyInput(event.target.value) }))} onBlur={() => setNewTransaction((prev) => ({ ...prev, value: toAccountingInput(prev.value) }))} className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-right text-[#493426]" /></label>
              <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                <div className="grid gap-1">
                  <button type="button" onClick={() => setShowNewTransactionDiscount((visible) => !visible)} className="w-fit text-left text-sm text-[#765f48] hover:text-[#493426]">
                    {!showNewTransactionDiscount && <Plus className="mr-1 inline size-4" />}Desconto
                  </button>
                  {showNewTransactionDiscount && (
                    <span className="flex items-center rounded-lg border border-[#e6d6bf] px-3 text-sm text-[#493426]">
                      <span>R$</span>
                      <input autoFocus inputMode="decimal" value={newTransaction.discount} onChange={(event) => setNewTransaction((prev) => ({ ...prev, discount: sanitizeCurrencyInput(event.target.value) }))} onBlur={() => setNewTransaction((prev) => ({ ...prev, discount: toAccountingInput(prev.discount) }))} className="min-w-0 flex-1 bg-transparent px-2 py-2 text-right outline-none" />
                    </span>
                  )}
                </div>
                <div className="grid gap-1">
                  <button type="button" onClick={() => setShowNewTransactionJuros((visible) => !visible)} className="w-fit text-left text-sm text-[#765f48] hover:text-[#493426]">
                    {!showNewTransactionJuros && <Plus className="mr-1 inline size-4" />}Acréscimo
                  </button>
                  {showNewTransactionJuros && (
                    <span className="flex items-center rounded-lg border border-[#e6d6bf] px-3 text-sm text-[#493426]">
                      <span>R$</span>
                      <input autoFocus inputMode="decimal" value={newTransaction.juros} onChange={(event) => setNewTransaction((prev) => ({ ...prev, juros: sanitizeCurrencyInput(event.target.value) }))} onBlur={() => setNewTransaction((prev) => ({ ...prev, juros: toAccountingInput(prev.juros) }))} className="min-w-0 flex-1 bg-transparent px-2 py-2 text-right outline-none" />
                    </span>
                  )}
                </div>
              </div>
              {hasPaymentStatusColumn && <label className="grid gap-1 text-sm text-[#765f48]">Pagamento<select value={newTransaction.paymentStatus} onChange={(event) => setNewTransaction((prev) => ({ ...prev, paymentStatus: event.target.value }))} className="rounded-lg border border-[#e6d6bf] px-3 py-2 text-[#493426]"><option value="pending">Pendente</option><option value="paid">Pago</option></select></label>}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setShowNewTransactionModal(false)} className="rounded-lg border border-[#e6d6bf] px-4 py-2 text-sm text-[#765f48]">Fechar</button>
              <button type="submit" className="rounded-lg bg-[#493426] px-5 py-2 text-sm font-semibold text-white">Salvar lançamento</button>
            </div>
          </form>
        </div>
      )}

      {showFinanceCatalogModal && hasFinanceCatalogSchema && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6" onClick={() => setShowFinanceCatalogModal(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-[2rem] border border-[#e4cfab] bg-white p-5 shadow-[0_32px_80px_rgba(56,41,31,0.2)] sm:p-7" onClick={(event) => event.stopPropagation()}>
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Catálogo versionado</p>
                <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Serviços, produtos e preços por máquina</h3>
                <p className="mt-1 max-w-3xl text-sm text-[#8e7358]">Novos preços são acrescentados com uma data de vigência; versões antigas e valores de lançamentos já realizados não são alterados. Desative itens que não serão mais usados para removê-los das opções de novos lançamentos.</p>
              </div>
              <button type="button" onClick={() => setShowFinanceCatalogModal(false)} className="grid size-8 shrink-0 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2]" aria-label="Fechar cadastro">
                <X className="size-4" />
              </button>
            </div>

            <form
              className="mb-6 grid gap-3 rounded-2xl border border-[#e4cfab] bg-[#fff9f0] p-4 sm:grid-cols-2 lg:grid-cols-6"
              onSubmit={(event) => { event.preventDefault(); void addCatalogItem(); }}
            >
              <input
                value={newCatalogItem.name}
                onChange={(event) => setNewCatalogItem((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Nome do item"
                aria-label="Nome do produto ou serviço"
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm sm:col-span-2"
                required
              />
              <select
                value={newCatalogItem.itemType}
                onChange={(event) => {
                  const itemType = event.target.value as "service" | "product";
                  setNewCatalogItem((prev) => ({ ...prev, itemType, machineCode: itemType === "product" ? "shared" : prev.machineCode }));
                }}
                aria-label="Tipo de item"
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm"
              >
                <option value="service">Serviço</option>
                <option value="product">Produto</option>
              </select>
              <select
                value={newCatalogItem.machineCode}
                onChange={(event) => setNewCatalogItem((prev) => ({ ...prev, machineCode: event.target.value as ClinicMachineCode }))}
                aria-label="Máquina"
                disabled={newCatalogItem.itemType === "product"}
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm disabled:bg-[#f3eee6]"
              >
                <option value="horizontal_sunray">Deitada — Sunray</option>
                <option value="vertical_fiorini">Em pé — Fiorini</option>
                <option value="shared">Sem máquina</option>
              </select>
              <select
                value={newCatalogItem.categoryName}
                onChange={(event) => setNewCatalogItem((prev) => ({ ...prev, categoryName: event.target.value }))}
                aria-label="Categoria do item"
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm"
              >
                {financeCategories.filter((category) => category.is_active).map((category) => (
                  <option key={category.id} value={category.name}>{category.name}</option>
                ))}
              </select>
              <input
                type="text"
                inputMode="decimal"
                value={newCatalogItem.price}
                onChange={(event) => setNewCatalogItem((prev) => ({ ...prev, price: sanitizeCurrencyInput(event.target.value) }))}
                placeholder="Preço (R$)"
                aria-label="Preço inicial"
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm text-right"
                required
              />
              <input
                type="date"
                value={newCatalogItem.validFrom}
                onChange={(event) => setNewCatalogItem((prev) => ({ ...prev, validFrom: event.target.value }))}
                aria-label="Data de início do preço"
                className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm"
                required
              />
              <button type="submit" className="flex items-center justify-center gap-2 rounded-xl bg-[#493426] px-4 py-2 text-sm font-semibold text-white hover:bg-[#684934] sm:col-span-2 lg:col-span-6">
                <Plus className="size-4" /> Criar item inativo e registrar preço inicial
              </button>
            </form>

            <div className="space-y-3">
              {financeCatalog.length === 0 && <p className="rounded-xl bg-[#fcf8f2] p-4 text-sm text-[#8e7358]">Nenhum item cadastrado.</p>}
              {financeCatalog.map((item) => {
                const currentPrice = getClinicPriceForDate(financePriceVersions, item.id, clinicLocalDateString(today));
                const latestVersionDate = financePriceVersions
                  .filter((version) => version.catalog_id === item.id)
                  .reduce<string | null>((latest, version) => !latest || version.valid_from > latest ? version.valid_from : latest, null);
                const minimumDate = new Date(`${latestVersionDate ?? clinicLocalDateString(today)}T12:00:00`);
                if (latestVersionDate) minimumDate.setDate(minimumDate.getDate() + 1);
                const todayString = clinicLocalDateString(today);
                const defaultPriceDate = clinicLocalDateString(minimumDate) < todayString ? todayString : clinicLocalDateString(minimumDate);
                const margin = currentPrice && item.unit_cost !== null && currentPrice.amount > 0
                  ? ((currentPrice.amount - item.unit_cost) / currentPrice.amount) * 100
                  : null;
                const itemVersions = financePriceVersions
                  .filter((version) => version.catalog_id === item.id)
                  .sort((a, b) => b.valid_from.localeCompare(a.valid_from));
                return (
                  <article key={item.id} className="rounded-2xl border border-[#efe0cb] bg-[#fcf8f2] p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-semibold text-[#38291f]">{item.name}</h4>
                          <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#7f6a51]">
                            {item.machine_code === "horizontal_sunray" ? "Deitada — Sunray" : item.machine_code === "vertical_fiorini" ? "Em pé — Fiorini" : "Sem máquina"}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${item.is_active ? "bg-[#eaf5ec] text-[#24733a]" : "bg-[#f3eee6] text-[#7f6a51]"}`}>
                            {item.is_active ? "Ativo" : "Inativo"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#8e7358]">
                          Categoria: {item.category_name} · Preço atual: {currentPrice ? fmtBRL(currentPrice.amount) : "Não cadastrado"}
                          {margin === null ? " · Margem: dados indisponíveis" : ` · Margem bruta estimada: ${margin.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={item.regulatory_status}
                          onChange={(event) => void updateCatalogRegulatoryStatus(item, event.target.value as ClinicFinanceCatalogItem["regulatory_status"])}
                          aria-label={`Regularidade de ${item.name}`}
                          className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-xs"
                        >
                          <option value="pending_review">Aguardando verificação</option>
                          <option value="approved">Regularidade verificada</option>
                          <option value="restricted">Restrito</option>
                        </select>
                        <button
                          type="button"
                          disabled={item.regulatory_status !== "approved"}
                          onClick={() => void toggleCatalogItem(item)}
                          className="rounded-xl border border-[#d0a253] bg-white px-3 py-2 text-xs font-semibold text-[#7a5620] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {item.is_active ? "Desativar" : "Ativar"}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-3 border-t border-[#eadcc8] pt-3 sm:grid-cols-2">
                      <div className="flex flex-wrap items-end gap-2">
                        <label className="flex-1 text-xs text-[#7f6a51]">
                          Custo unitário (opcional)
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newCatalogCosts[item.id] ?? (item.unit_cost === null ? "" : toAccountingInput(String(item.unit_cost)))}
                            onChange={(event) => setNewCatalogCosts((prev) => ({ ...prev, [item.id]: sanitizeCurrencyInput(event.target.value) }))}
                            className="mt-1 w-full rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm text-right"
                          />
                        </label>
                        <button type="button" onClick={() => void updateCatalogCost(item)} className="rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-xs text-[#7a5620]">
                          Salvar custo
                        </button>
                      </div>
                      <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <label className="text-xs text-[#7f6a51]">
                          Novo preço (R$)
                          <input
                            type="text"
                            inputMode="decimal"
                            value={newCatalogPrices[item.id] ?? ""}
                            onChange={(event) => setNewCatalogPrices((prev) => ({ ...prev, [item.id]: sanitizeCurrencyInput(event.target.value) }))}
                            className="mt-1 w-full rounded-xl border border-[#d9c5a2] bg-white px-3 py-2 text-sm text-right"
                          />
                        </label>
                        <label className="text-xs text-[#7f6a51]">
                          Vigente a partir de
                          <input
                            type="date"
                            value={newCatalogPriceDates[item.id] ?? defaultPriceDate}
                            onChange={(event) => setNewCatalogPriceDates((prev) => ({ ...prev, [item.id]: event.target.value }))}
                            className="mt-1 w-full rounded-xl border border-[#d9c5a2] bg-white px-2 py-2 text-xs"
                          />
                        </label>
                        <button type="button" onClick={() => void appendCatalogPrice(item)} className="rounded-xl bg-[#493426] px-3 py-2 text-xs font-semibold text-white hover:bg-[#684934]">
                          Registrar
                        </button>
                      </div>
                    </div>
                    {itemVersions.length > 0 && (
                      <details className="mt-3 text-xs text-[#7f6a51]">
                        <summary className="cursor-pointer">Histórico de preços ({itemVersions.length})</summary>
                        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                          {itemVersions.map((version) => (
                            <li key={version.id}>{new Date(`${version.valid_from}T00:00:00`).toLocaleDateString("pt-BR")}: {fmtBRL(version.amount)}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal protocolos e serviços */}
      {showProtocolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowProtocolModal(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative w-full max-w-md rounded-[2rem] border border-[#e4cfab] bg-white p-6 shadow-[0_32px_80px_rgba(56,41,31,0.2)]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Tabela de preços</p>
                <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Protocolos e Serviços</h3>
                <p className="mt-1 text-xs text-[#8e7358]">Ao digitar o nome do protocolo, o valor é preenchido automaticamente quando houver preço cadastrado.</p>
              </div>
              <button type="button" onClick={() => setShowProtocolModal(false)} className="grid size-8 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2]">
                <X className="size-4" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-[1fr_100px_40px] gap-2 items-center">
              <input type="text" placeholder="Nome do protocolo" value={newProtocol.name}
                onChange={(e) => setNewProtocol((p) => ({ ...p, name: e.target.value }))}
                onKeyDown={(e) => e.key === "Enter" && addProtocol()}
                className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-2.5 text-sm text-[#2d2016] outline-none focus:border-[#b7802c]" />
              <input type="text" inputMode="decimal" placeholder="Valor (opcional)" value={newProtocol.value}
                onChange={(e) => setNewProtocol((p) => ({ ...p, value: e.target.value }))}
                onBlur={(e) => setNewProtocol((p) => ({ ...p, value: toAccountingInput(e.target.value) }))}
                onKeyDown={(e) => e.key === "Enter" && addProtocol()}
                className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-3 py-2.5 text-sm text-right text-[#2d2016] outline-none focus:border-[#b7802c]" />
              <button type="button" onClick={addProtocol}
                className="grid size-10 place-items-center rounded-2xl border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] text-[#2a1a06] hover:brightness-105">
                <Plus className="size-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {protocols.map((proto, idx) => (
                <div key={idx} className="grid grid-cols-[1fr_100px_auto] items-center gap-2 rounded-2xl border border-[#efe0cb] bg-[#fcf8f2] px-4 py-2.5">
                  {editingProtoIdx === idx ? (
                    <>
                      <input autoFocus value={editingProtoVal.name}
                        onChange={(e) => setEditingProtoVal((p) => ({ ...p, name: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") confirmEditProto(idx); if (e.key === "Escape") setEditingProtoIdx(null); }}
                        className="rounded-xl border border-[#b7802c] bg-white px-3 py-1 text-sm uppercase outline-none" />
                      <input type="text" inputMode="decimal" value={editingProtoVal.value}
                        onChange={(e) => setEditingProtoVal((p) => ({ ...p, value: sanitizeCurrencyInput(e.target.value) }))}
                        onBlur={(e) => setEditingProtoVal((p) => ({ ...p, value: toAccountingInput(e.target.value) }))}
                        onKeyDown={(e) => { if (e.key === "Enter") confirmEditProto(idx); if (e.key === "Escape") setEditingProtoIdx(null); }}
                        className="rounded-xl border border-[#b7802c] bg-white px-3 py-1 text-sm text-right outline-none" />
                      <div className="flex gap-1">
                        <button type="button" onClick={() => confirmEditProto(idx)} className="text-[#16a34a] hover:text-[#14532d]"><Check className="size-4" /></button>
                        <button type="button" onClick={() => setEditingProtoIdx(null)} className="text-[#c9b89a] hover:text-[#dc2626]"><X className="size-4" /></button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-sm font-semibold text-[#38291f] uppercase">{proto.name}</span>
                      <span className="text-right text-sm font-bold text-[#16a34a]">{proto.value.trim() ? fmtBRL(parseBRL(proto.value)) : "-"}</span>
                      <div className="flex gap-1">
                        <button type="button" onClick={() => { setEditingProtoIdx(idx); setEditingProtoVal({ name: proto.name, value: proto.value }); }} className="text-[#c9b89a] hover:text-[#b7802c]"><Pencil className="size-4" /></button>
                        <button type="button" onClick={() => removeProtocol(idx)} className="text-[#c9b89a] hover:text-[#dc2626]"><X className="size-4" /></button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal categorias */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowCatModal(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <div className="relative w-full max-w-md rounded-[2rem] border border-[#e4cfab] bg-white p-6 shadow-[0_32px_80px_rgba(56,41,31,0.2)]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Planilha</p>
                <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Despesas</h3>
                <p className="mt-1 text-xs text-[#8e7358]">As despesas aparecem nas opções de descrição dos lançamentos.</p>
              </div>
              <button type="button" onClick={() => setShowCatModal(false)} className="grid size-8 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2]">
                <X className="size-4" />
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              <input
                type="text"
                placeholder="Nova despesa..."
                value={newCat}
                onChange={(e) => setNewCat(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCategory()}
                className="flex-1 rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-2.5 text-sm text-[#2d2016] outline-none focus:border-[#b7802c]"
              />
              <button
                type="button"
                onClick={addCategory}
                className="grid size-10 shrink-0 place-items-center rounded-2xl border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] text-[#2a1a06] transition hover:brightness-105"
              >
                <Plus className="size-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2">
              {categories.length === 0 && (
                <p className="text-center text-sm text-[#94a3b8] py-4">Nenhuma categoria cadastrada.</p>
              )}
              {categories.map((cat, idx) => {
                const financeCategory = financeCategories.find((category) => category.name === cat);
                return (
                <div key={idx} className="flex items-center gap-2 rounded-2xl border border-[#efe0cb] bg-[#fcf8f2] px-4 py-2.5">
                  {editingCatIdx === idx ? (
                    <>
                      <input
                        autoFocus
                        value={editingCatValue}
                        onChange={(e) => setEditingCatValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") confirmEditCat(idx); if (e.key === "Escape") setEditingCatIdx(null); }}
                        className="flex-1 rounded-xl border border-[#b7802c] bg-white px-3 py-1 text-sm text-[#2d2016] outline-none"
                      />
                      <button type="button" onClick={() => confirmEditCat(idx)} className="text-[#16a34a] hover:text-[#14532d]"><Check className="size-4" /></button>
                      <button type="button" onClick={() => setEditingCatIdx(null)} className="text-[#c9b89a] hover:text-[#dc2626]"><X className="size-4" /></button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-sm text-[#38291f]">{cat}{financeCategory && !financeCategory.is_active ? " (inativa)" : ""}</span>
                      <button type="button" onClick={() => { setEditingCatIdx(idx); setEditingCatValue(cat); }} className="text-[#c9b89a] hover:text-[#b7802c]"><Pencil className="size-4" /></button>
                      {hasFinanceCatalogSchema && financeCategory ? (
                        <button type="button" onClick={() => financeCategory.is_active ? removeCategory(cat) : void setFinanceCategoryActive(financeCategory, true)} className="text-xs font-semibold text-[#7a5620] hover:text-[#b7802c]">
                          {financeCategory.is_active ? "Desativar" : "Reativar"}
                        </button>
                      ) : (
                        <button type="button" onClick={() => removeCategory(cat)} className="text-[#c9b89a] hover:text-[#dc2626]"><X className="size-4" /></button>
                      )}
                    </>
                  )}
                </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Datalist com todas as sugestões */}
      <datalist id="desc-suggestions">
        {allDescSuggestions.map((s) => <option key={s} value={s} />)}
      </datalist>

      {isPersonal && (
        <section className="flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Entradas</p>
            <h3 className="mt-1 text-2xl font-semibold text-[#38291f]">RECEITAS</h3>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white">
                <tr>
                  <th className="px-3 py-3">Data</th>
                  <th className="px-3 py-3">Descrição da receita</th>
                  <th className="px-3 py-3 text-right">Valor</th>
                  <th className="px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ede2ce]">
                {incomeRows.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-[#a88c6a]">Nenhuma receita lançada. Use “Adicionar receita” para começar.</td></tr>
                ) : incomeRows.map((row) => (
                  <tr key={row.id} className="bg-white hover:bg-[#fffdf7]">
                    <td className="px-3 py-2"><input aria-label="Data da receita" type="date" value={row.date} onChange={(event) => updateRow(row.id, { date: event.target.value })} className="w-full min-w-32 rounded-lg border border-[#efe0cb] bg-transparent px-2 py-2 text-sm text-[#2d2016] outline-none focus:border-[#b7802c]" /></td>
                    <td className="px-3 py-2"><input aria-label="Descrição da receita" type="text" value={row.description} onChange={(event) => updateRow(row.id, { description: event.target.value })} placeholder="Ex.: Salário, vendas, comissão" className="w-full min-w-48 rounded-lg border border-[#efe0cb] bg-transparent px-2 py-2 text-sm text-[#2d2016] outline-none focus:border-[#b7802c]" /></td>
                    <td className="px-3 py-2"><input aria-label="Valor da receita" type="text" inputMode="decimal" value={row.value} onChange={(event) => updateRow(row.id, { value: sanitizeCurrencyInput(event.target.value) })} onBlur={(event) => updateRow(row.id, { value: toAccountingInput(event.target.value) })} placeholder="0,00" className="ml-auto block w-24 rounded-lg border border-[#efe0cb] bg-transparent px-2 py-2 text-right font-semibold text-[#16a34a] outline-none focus:border-[#b7802c]" /></td>
                    <td className="px-3 py-2 text-right font-bold text-[#16a34a]">{fmtBRL(parseBRL(row.value))}</td>
                    <td className="px-2 py-2 text-center"><button type="button" aria-label={`Excluir receita ${row.description || "sem descrição"}`} disabled={deletingRowIds.includes(row.id)} onClick={() => void removeRow(row.id)} className="grid size-7 place-items-center rounded-full text-[#c9b89a] transition hover:bg-[#fff1f2] hover:text-[#dc2626] disabled:cursor-not-allowed disabled:opacity-30"><X className="size-4" /></button></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#e8d9be] bg-[#fdf8f0]">
                  <td colSpan={3} className="px-3 py-3 text-center text-sm font-bold uppercase tracking-[0.2em] text-[#38291f]">Total de receitas</td>
                  <td className="px-3 py-3 text-right text-sm font-bold text-[#16a34a]">{fmtBRL(receitas)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <button type="button" onClick={addPersonalIncomeRow} className="flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105">
            <Plus className="size-4" /> Adicionar receita
          </button>
        </section>
      )}

      <section className={!isPersonal ? "order-2" : ""}>
      <div>
        <h3 className="mt-1 text-2xl font-semibold text-[#38291f]">LANÇAMENTOS</h3>
        {isPersonal && <p className="mt-1 text-sm text-[#7f6a51]">Aluguel, Água, Luz, Internet e Gás ficam fixos aqui. Preencha o valor de cada mês.</p>}
      </div>

      {/* Tabela */}
      <div id={!isPersonal ? "clinic-transactions" : undefined} className="overflow-visible rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
        {/* Cabeçalho */}
        <div className={`grid ${essentialGrid} border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
          <div className={`px-3 py-3 ${!isPersonal ? "col-start-1" : ""}`}>{isPersonal ? "Vencimento" : "Data"}</div>
          <div className={`px-3 py-3 ${!isPersonal ? "col-start-3" : ""}`}>{isPersonal ? "Serviços" : "Protocolos e serviços"}</div>
          {!isPersonal && <div className="col-start-2 px-3 py-3">Categoria</div>}
          {!isPersonal && <div className="col-start-4 px-3 py-3">Tipo</div>}
          <div className={`px-3 py-3 text-right ${!isPersonal ? "col-start-5" : ""}`}>Valor</div>
          {isPersonal && <div className="px-2 py-3 text-center">Pago</div>}
          {!isPersonal && <div className="col-start-6 px-3 py-3 text-right">Desconto</div>}
          {!isPersonal && <div className="col-start-7 px-3 py-3 text-right">Acréscimo</div>}
          <div className={`px-2 py-3 ${!isPersonal ? "col-start-8" : ""}`} />
        </div>

        {/* Linhas */}
        {essentialRows.length === 0 && (
          <div className="px-4 py-8 text-center text-sm text-[#a88c6a]">
            {isPersonal ? "Nenhuma despesa cadastrada. " : "Nenhum lançamento. "}Clique em <strong>+ {isPersonal ? "Adicionar despesa" : "Novo lançamento"}</strong> para começar.
          </div>
        )}
        {essentialRows.map((row, idx) => (
          <div
            key={row.id}
            onClick={() => setEditId(row.id)}
            onBlurCapture={(e) => {
              const nextTarget = e.relatedTarget as Node | null;
              if (nextTarget && e.currentTarget.contains(nextTarget)) return;
              releasePendingRow(row.id);
            }}
            className={`grid ${essentialGrid} border-b border-[#ede2ce] transition-colors ${row.transactionStatus === "canceled" || row.transactionStatus === "missed" ? "bg-[#f3eee6] text-[#927d67]" : editId === row.id ? "bg-[#fffdf7]" : idx % 2 === 0 ? "bg-white hover:bg-[#fffdf7]" : "bg-[#fdf8f0] hover:bg-[#fffdf7]"} cursor-pointer`}
          >
            {/* Data */}
            <div className={cellCls}>
              <div className="grid gap-1">
                <input
                  type="date" aria-label={isPersonal ? "Data de vencimento" : "Data"} value={row.date}
                  onChange={(e) => { e.stopPropagation(); updateRow(row.id, { date: e.target.value }); }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={inputCls}
                />
                {formatWeekday(row.date) && (
                  <span className="text-[11px] capitalize text-[#8b7864]">{formatWeekday(row.date)}</span>
                )}
              </div>
            </div>
            {/* Descrição — combobox com dropdown */}
            <div data-desc-combobox="true" className={`${cellCls} relative ${!isPersonal ? "col-start-3" : ""}`} onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-1">
                <input
                  placeholder={isPersonal ? "Descrição do serviço" : "Descrição do lançamento"}
                  value={row.description}
                  onChange={(e) => handleDescriptionChange(row.id, e.target.value)}
                  onFocus={() => setOpenSuggestId(row.id)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    setOpenSuggestId(null);
                    (e.target as HTMLInputElement).blur();
                  }}
                  className={inputCls + " flex-1"}
                />
                {!isPersonal && <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSuggestId(openSuggestId === row.id ? null : row.id);
                  }}
                  className="shrink-0 text-[#b8a68a] hover:text-[#7a5620] transition"
                  title="Ver protocolos e serviços"
                >
                  <svg viewBox="0 0 10 6" className="size-3 fill-current"><path d="M0 0l5 6 5-6z"/></svg>
                </button>}
              </div>
              {!isPersonal && row.type === "Receita" && hasFinanceCatalogSchema && (
                <select
                  aria-label={`Serviço e máquina de ${row.description || "novo lançamento"}`}
                  value={row.financeCatalogId ? String(row.financeCatalogId) : ""}
                  onChange={(event) => {
                    event.stopPropagation();
                    const catalogId = Number(event.target.value);
                    if (catalogId) selectCatalogItem(row.id, catalogId);
                    else updateRow(row.id, {
                      financeCatalogId: null,
                      priceVersionId: null,
                      machineCode: null,
                      unitCostSnapshot: null,
                      manualPriceOverride: null,
                    });
                  }}
                  onClick={(event) => event.stopPropagation()}
                  className="mt-2 w-full rounded-lg border border-[#efe0cb] bg-white px-2 py-1.5 text-xs text-[#7a5620]"
                >
                  <option value="">Selecionar serviço e preço vigente</option>
                  {financeCatalog
                    .filter((item) => (item.is_active && item.regulatory_status === "approved") || item.id === row.financeCatalogId)
                    .map((item) => {
                      const price = getClinicPriceForDate(financePriceVersions, item.id, row.date || clinicLocalDateString(today));
                      const machine = item.machine_code === "horizontal_sunray" ? "Deitada — Sunray" : item.machine_code === "vertical_fiorini" ? "Em pé — Fiorini" : "Sem máquina";
                      return (
                        <option key={item.id} value={item.id}>
                          {item.name} · {machine} · {price ? fmtBRL(price.amount) : "sem preço vigente"}
                          {!item.is_active ? " · inativo" : ""}
                        </option>
                      );
                    })}
                </select>
              )}
              {!isPersonal && hasFinanceCatalogSchema && (
                <select
                  aria-label={`Situação do pagamento de ${row.description || "lançamento"}`}
                  value={row.paymentStatus ?? ""}
                  disabled={!hasPaymentStatusColumn}
                  onChange={(event) => {
                    const paymentStatus = event.target.value || null;
                    updateRow(row.id, {
                      paymentStatus,
                      ...(paymentStatus === "paid" ? { paid: true } : paymentStatus === "pending" ? { paid: false } : {}),
                    });
                  }}
                  onClick={(event) => event.stopPropagation()}
                  title={hasPaymentStatusColumn ? "Situação do pagamento" : "Migration de pagamentos ainda não aplicada"}
                  className="mt-2 w-full rounded-lg border border-[#efe0cb] bg-white px-2 py-1.5 text-xs text-[#7a5620] disabled:bg-[#f3eee6] disabled:text-[#a88c6a]"
                >
                  <option value="">Pagamento: não informado</option>
                  <option value="pending">Pendente</option>
                  <option value="paid">Pago</option>
                  <option value="partial">Parcial</option>
                  <option value="overdue">Atrasado</option>
                </select>
              )}
              {!isPersonal && hasFinanceCatalogSchema && (
                <select
                  aria-label={`Situação do lançamento de ${row.description || "lançamento"}`}
                  value={row.transactionStatus ?? ""}
                  onChange={(event) => changeTransactionStatus(row.id, (event.target.value || null) as ClinicTx["transactionStatus"])}
                  onClick={(event) => event.stopPropagation()}
                  className={`mt-2 w-full rounded-lg border border-[#efe0cb] px-2 py-1.5 text-xs ${row.transactionStatus === "canceled" || row.transactionStatus === "missed" ? "bg-[#f3eee6] text-[#7f6a51]" : "bg-white text-[#7a5620]"}`}
                >
                  <option value="">Situação: não informada</option>
                  <option value="confirmed">Confirmado</option>
                  <option value="canceled">Cancelado</option>
                  <option value="missed">Ausência</option>
                </select>
              )}
              {!isPersonal && hasFinanceCatalogSchema && (
                <select
                  aria-label={`Forma de pagamento de ${row.description || "lançamento"}`}
                  value={row.paymentMethod ?? ""}
                  onChange={(event) => updateRow(row.id, { paymentMethod: event.target.value || null })}
                  onClick={(event) => event.stopPropagation()}
                  className="mt-2 w-full rounded-lg border border-[#efe0cb] bg-white px-2 py-1.5 text-xs text-[#7a5620]"
                >
                  <option value="">Forma de pagamento</option>
                  <option value="pix">Pix</option>
                  <option value="dinheiro">Dinheiro</option>
                  <option value="cartao_credito">Cartão de crédito</option>
                  <option value="cartao_debito">Cartão de débito</option>
                  <option value="transferencia">Transferência</option>
                  <option value="outro">Outro</option>
                </select>
              )}
              {!isPersonal && row.manualPriceOverride && hasFinanceCatalogSchema && (
                <input
                  aria-label={`Motivo do ajuste de preço de ${row.description || "lançamento"}`}
                  value={row.priceOverrideNote ?? ""}
                  onChange={(event) => updateRow(row.id, { priceOverrideNote: event.target.value }, { persist: false })}
                  onBlur={(event) => updateRow(row.id, { priceOverrideNote: event.target.value })}
                  onClick={(event) => event.stopPropagation()}
                  placeholder="Motivo do ajuste (opcional)"
                  className="mt-2 w-full rounded-lg border border-[#efe0cb] bg-white px-2 py-1.5 text-xs text-[#7a5620]"
                />
              )}
              {/* Dropdown de sugestões — abre para baixo */}
              {!isPersonal && row.type === "Receita" && openSuggestId === row.id && allDescSuggestions.length > 0 && (
                <div
                  className="absolute left-0 top-full z-50 mt-1 max-h-56 w-56 overflow-y-auto rounded-2xl border border-[#e4cfab] bg-white shadow-[0_16px_40px_rgba(56,41,31,0.18)]"
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                >
                  {allDescSuggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDescriptionChange(row.id, s);
                        setOpenSuggestId(null);
                      }}
                      className={`w-full px-4 py-2.5 text-left text-sm transition hover:bg-[#fdf3e0] ${row.description.toUpperCase() === s ? "bg-[#fef7eb] font-semibold text-[#7a5620]" : "text-[#38291f]"}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {!isPersonal && row.type === "Receita" && openSuggestId === row.id && allDescSuggestions.length === 0 && (
                <div className="absolute left-0 top-full z-50 mt-1 w-56 rounded-2xl border border-[#e4cfab] bg-white px-4 py-3 text-sm text-[#94a3b8] shadow-[0_16px_40px_rgba(56,41,31,0.18)]">
                  Nenhum protocolo cadastrado ainda.
                </div>
              )}
            </div>
            {/* Categoria */}
            {!isPersonal && <div className={`${cellCls} relative col-start-2`}>
              <select
                value={row.category}
                onChange={(e) => {
                  e.stopPropagation();
                  const category = hasFinanceCatalogSchema
                    ? financeCategories.find((item) => item.name === e.target.value)
                    : undefined;
                  updateRow(row.id, {
                    category: e.target.value as ClinicTxCategory,
                    ...(hasFinanceCatalogSchema ? { financeCategoryId: category?.id ?? null } : {}),
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  (e.target as HTMLSelectElement).blur();
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full appearance-none bg-transparent pr-5 outline-none text-sm text-[#2d2016] cursor-pointer focus:bg-[#fffdf7]"
              >
                {[
                  ...clinicCategoriesForType(row.type),
                  ...(clinicCategoriesForType(row.type).includes(row.category) ? [] : [row.category]),
                ].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#b7802c]">▾</span>
            </div>}
            {/* Tipo */}
            {!isPersonal &&             <div className={`${cellCls} relative col-start-4`}>
              <select
                value={row.type}
                onChange={(e) => {
                  e.stopPropagation();
                  const type = e.target.value as ClinicTxType;
                  const validCategories = clinicCategoriesForType(type);
                  const category = validCategories.includes(row.category) ? row.category : validCategories[0];
                  const financeCategory = financeCategories.find((item) => item.name === category);
                  updateRow(row.id, {
                    type,
                    financeCatalogId: null,
                    priceVersionId: null,
                    machineCode: null,
                    unitCostSnapshot: null,
                    manualPriceOverride: null,
                    priceOverrideNote: null,
                    ...(category ? {
                      category: category as ClinicTxCategory,
                      ...(hasFinanceCatalogSchema ? { financeCategoryId: financeCategory?.id ?? null } : {}),
                    } : {}),
                  });
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  (e.target as HTMLSelectElement).blur();
                }}
                onClick={(e) => e.stopPropagation()}
                className={`w-full appearance-none bg-transparent pr-5 outline-none text-sm cursor-pointer focus:bg-[#fffdf7] font-semibold ${row.type === "Receita" ? "text-[#16a34a]" : "text-[#dc2626]"}`}
              >
                <option value="Receita">Receita</option>
                <option value="Despesa">Despesa</option>
              </select>
              <span className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 ${row.type === "Receita" ? "text-[#16a34a]" : "text-[#dc2626]"}`}>▾</span>
            </div>}
            {/* Valor */}
            <div className={`${cellCls} text-right ${!isPersonal ? "col-start-5" : ""}`}>
              <div className="flex items-center justify-end gap-1">
                <span className="text-xs text-[#94a3b8]">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={row.value}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { e.stopPropagation(); updateRow(row.id, { value: sanitizeCurrencyInput(e.target.value) }, { persist: false }); }}
                  onBlur={(e) => { e.stopPropagation(); updateRow(row.id, { value: toAccountingInput(e.target.value) }); }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    e.stopPropagation();
                    (e.target as HTMLInputElement).blur();
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`${inputCls} w-20 text-right font-semibold ${isPersonal || row.type === "Despesa" ? "text-[#dc2626]" : "text-[#16a34a]"}`}
                />
              </div>
            </div>
            {isPersonal && (
              <label className="flex items-center justify-center gap-2 border-r border-[#e8d9be] px-2 py-2 text-xs font-semibold text-[#6f5b42]">
                <input
                  type="checkbox"
                  aria-label={`Marcar ${row.description || "despesa"} como paga`}
                  checked={Boolean(row.paid)}
                  onChange={(event) => updateRow(row.id, { paid: event.target.checked })}
                  className="size-5 accent-[#16a34a]"
                />
              </label>
            )}
            {/* Desconto */}
            {!isPersonal && <div className={`${cellCls} col-start-6 text-right`}>
              <div className="flex items-center justify-end gap-1">
                {(row.discount && row.discount !== "0") ? <span className="text-xs text-[#94a3b8]">R$</span> : null}
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="—"
                  value={row.discount ?? ""}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { e.stopPropagation(); updateRow(row.id, { discount: sanitizeCurrencyInput(e.target.value) }, { persist: false }); }}
                  onBlur={(e) => { e.stopPropagation(); updateRow(row.id, { discount: toAccountingInput(e.target.value) }); }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    e.stopPropagation();
                    (e.target as HTMLInputElement).blur();
                  }}
                  onClick={(e) => e.stopPropagation()}
                  title={(parseBRL(row.discount ?? "") > 0 || parseBRL(row.juros ?? "") > 0) ? `Líquido: ${fmtBRL(Math.max(0, parseBRL(row.value) - parseBRL(row.discount ?? "") + parseBRL(row.juros ?? "")))}` : "Sem desconto/acréscimo"}
                  className={`${inputCls} w-20 text-right text-[#d97706]`}
                />
              </div>
            </div>}
            {/* Acréscimo */}
            {!isPersonal && <div className={`${cellCls} col-start-7 text-right`}>
              <div className="flex items-center justify-end gap-1">
                {(row.juros && row.juros !== "0") ? <span className="text-xs text-[#94a3b8]">R$</span> : null}
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="—"
                  value={row.juros ?? ""}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => { e.stopPropagation(); updateRow(row.id, { juros: sanitizeCurrencyInput(e.target.value) }, { persist: false }); }}
                  onBlur={(e) => { e.stopPropagation(); updateRow(row.id, { juros: toAccountingInput(e.target.value) }); }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    e.stopPropagation();
                    (e.target as HTMLInputElement).blur();
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`${inputCls} w-20 text-right text-[#0f766e]`}
                />
              </div>
            </div>}
            {/* Excluir */}
            <div className={`flex items-center justify-center px-1 ${!isPersonal ? "col-start-8" : ""}`}>
              <button
                type="button"
                disabled={deletingRowIds.includes(row.id)}
                aria-label={`Excluir lançamento ${row.description || "sem descrição"}`}
                title="Excluir lançamento"
                onClick={(e) => { e.stopPropagation(); void removeRow(row.id); }}
                className="grid size-6 place-items-center rounded-full text-[#c9b89a] transition hover:bg-[#fff1f2] hover:text-[#dc2626] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        ))}

        {/* Linha de total */}
        <div className={`grid ${essentialGrid} bg-[#fdf8f0] border-t-2 border-[#e8d9be]`}>
          <div className={`${isPersonal ? "col-span-2" : "col-span-6"} px-3 py-3 text-sm font-bold uppercase tracking-[0.2em] text-[#38291f] text-center`}>
            TOTAL
          </div>
          <div className="px-3 py-3 text-right">
            <span className={`text-sm font-bold ${isPersonal || saldo < 0 ? "text-[#dc2626]" : "text-[#16a34a]"}`}>
              {fmtBRL(isPersonal ? essentialTotal : saldo)}
            </span>
          </div>
          {isPersonal && <div />}
          <div />
        </div>
      </div>

      {/* Botão adicionar */}
      <button
        type="button"
        onClick={() => isPersonal ? void addRow() : setShowNewTransactionModal(true)}
        className="flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105"
      >
        <Plus className="size-4" /> {isPersonal ? "Adicionar despesa" : "Novo lançamento"}
      </button>
      </section>

      {isPersonal && (
        <section className="mt-2">
          <h3 className="text-2xl font-semibold text-[#38291f]">GASTOS EXTRAS</h3>
          <p className="mt-1 text-sm text-[#7f6a51]">Despesas mensais fixas. Atualize o vencimento e o valor, e marque quando pagar.</p>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <div className={`grid ${essentialGrid} min-w-[640px] border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
              <div className="px-3 py-3">Vencimento</div>
              <div className="px-3 py-3">Despesa</div>
              <div className="px-3 py-3 text-right">Valor</div>
              <div className="px-2 py-3" />
            </div>

            {orderedExtraExpenseRows.map((row) => (
              <div key={row.id} className={`grid ${essentialGrid} min-w-[640px] border-b border-[#ede2ce] bg-white`}>
                <div className={cellCls}>
                  <input aria-label={`Vencimento de ${row.description}`} type="date" value={row.date} onChange={(event) => updateExtraExpenseRow(row.id, { date: event.target.value })} className={inputCls} />
                </div>
                <div className={`${cellCls} flex items-center font-medium text-[#38291f]`}>
                  {PERSONAL_FIXED_EXTRA_EXPENSES.includes(row.description) ? row.description : (
                    <input aria-label="Descrição da despesa extra" type="text" value={row.description} onChange={(event) => updateExtraExpenseRow(row.id, { description: event.target.value })} className={inputCls} />
                  )}
                </div>
                <div className={`${cellCls} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-xs text-[#94a3b8]">R$</span>
                    <input aria-label={`Valor de ${row.description}`} type="text" inputMode="decimal" value={row.value} onFocus={(event) => event.target.select()} onChange={(event) => updateExtraExpenseRow(row.id, { value: sanitizeCurrencyInput(event.target.value) })} onBlur={(event) => updateExtraExpenseRow(row.id, { value: toAccountingInput(event.target.value) })} placeholder="0,00" className="w-24 bg-transparent text-right font-semibold text-[#dc2626] outline-none focus:bg-[#fffdf7]" />
                  </div>
                </div>
                <label className="flex items-center justify-center border-r border-[#e8d9be] px-2 py-2">
                  <input type="checkbox" aria-label={`Marcar ${row.description} como paga`} checked={Boolean(row.paid)} onChange={(event) => updateExtraExpenseRow(row.id, { paid: event.target.checked })} className="size-5 accent-[#16a34a]" />
                </label>
                {PERSONAL_FIXED_EXTRA_EXPENSES.includes(row.description) ? <div /> : (
                  <button type="button" aria-label={`Excluir despesa extra ${row.description}`} onClick={() => removeExtraExpenseRow(row.id)} className="grid place-items-center text-[#c9b89a] transition hover:text-[#dc2626]">
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            ))}

            <div className={`grid ${essentialGrid} min-w-[640px] border-t-2 border-[#e8d9be] bg-[#fdf8f0]`}>
              <div className="col-span-2 px-3 py-3 text-center text-sm font-bold uppercase tracking-[0.2em] text-[#38291f]">TOTAL</div>
              <div className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(extraExpenseTotal)}</div>
              <div />
              <div />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={addExtraExpenseRow} className="flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105">
              <Plus className="size-4" /> Adicionar despesa
            </button>
          </div>
        </section>
      )}

      {isPersonal && (
        <div className="mt-2">
          <h3 className="mt-1 text-2xl font-semibold text-[#38291f]">GASTOS NÃO ESSENCIAIS</h3>
          <p className="mt-1 text-sm text-[#7f6a51]">Tudo nesta seção é registrado como despesa.</p>

          <div className="mt-5 overflow-visible rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <div className={`grid ${essentialGrid} border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
              <div className="px-3 py-3">Data</div>
              <div className="px-3 py-3">Serviços</div>
              <div className="px-3 py-3 text-right">Valor</div>
              <div className="px-2 py-3" />
            </div>

            {orderedNonEssentialRows.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-[#a88c6a]">
                Nenhuma despesa cadastrada. Clique em <strong>+ Adicionar despesa</strong> para começar.
              </div>
            )}

            {orderedNonEssentialRows.map((row, idx) => (
              <div
                key={row.id}
                onClick={() => setNonEssentialEditId(row.id)}
                onBlurCapture={(e) => {
                  const nextTarget = e.relatedTarget as Node | null;
                  if (nextTarget && e.currentTarget.contains(nextTarget)) return;
                  releaseNonEssentialPendingRow(row.id);
                }}
                className={`grid ${essentialGrid} border-b border-[#ede2ce] transition-colors ${nonEssentialEditId === row.id ? "bg-[#fffdf7]" : idx % 2 === 0 ? "bg-white hover:bg-[#fffdf7]" : "bg-[#fdf8f0] hover:bg-[#fffdf7]"} cursor-pointer`}
              >
                <div className={cellCls}>
                  <input
                    type="date"
                    value={row.date}
                    onChange={(e) => { e.stopPropagation(); updateNonEssentialRow(row.id, { date: e.target.value }); }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      (e.target as HTMLInputElement).blur();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={inputCls}
                  />
                </div>

                <div data-desc-combobox="true" className={`${cellCls} relative`} onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <input
                      placeholder="Descrição do serviço"
                      value={row.description}
                      onChange={(e) => updateNonEssentialRow(row.id, { description: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        setOpenSuggestId(null);
                        (e.target as HTMLInputElement).blur();
                      }}
                      className={inputCls + " flex-1"}
                    />
                  </div>
                </div>

                <div className={`${cellCls} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-xs text-[#94a3b8]">R$</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={row.value}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => { e.stopPropagation(); updateNonEssentialRow(row.id, { value: sanitizeCurrencyInput(e.target.value) }); }}
                      onBlur={(e) => { e.stopPropagation(); updateNonEssentialRow(row.id, { value: toAccountingInput(e.target.value) }); }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        e.stopPropagation();
                        const target = e.target as HTMLInputElement;
                        updateNonEssentialRow(row.id, { value: toAccountingInput(target.value) });
                        target.blur();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`${inputCls} w-20 text-right font-semibold text-[#dc2626]`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-center px-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeNonEssentialRow(row.id); }}
                    className="grid size-6 place-items-center rounded-full text-[#c9b89a] hover:bg-[#fff1f2] hover:text-[#dc2626] transition"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className={`grid ${essentialGrid} bg-[#fdf8f0] border-t-2 border-[#e8d9be]`}>
              <div className="col-span-2 px-3 py-3 text-sm font-bold uppercase tracking-[0.2em] text-[#38291f] text-center">
                TOTAL
              </div>
              <div className="px-3 py-3 text-right">
                <span className="text-sm font-bold text-[#dc2626]">
                  {fmtBRL(nonEssentialTotal)}
                </span>
              </div>
              <div />
            </div>
          </div>

          <button
            type="button"
            onClick={addNonEssentialRow}
            className="mt-4 flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105"
          >
            <Plus className="size-4" /> Adicionar despesa
          </button>
        </div>
      )}

      {isPersonal && (
        <section className="mt-2">
          <h3 className="text-2xl font-semibold text-[#38291f]">GASTOS CARRO E MOTO</h3>
          <p className="mt-1 text-sm text-[#7f6a51]">Registre aqui despesas de carro ou moto; os valores ficam separados por mês.</p>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <div className={`grid ${essentialGrid} min-w-[620px] border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
              <div className="px-3 py-3">Data</div>
              <div className="px-3 py-3">Descrição do gasto</div>
              <div className="px-3 py-3 text-right">Valor</div>
              <div className="px-2 py-3" />
            </div>

            {orderedVehicleExpenseRows.length === 0 && (
              <div className="min-w-[620px] px-4 py-8 text-center text-sm text-[#a88c6a]">
                Nenhuma despesa cadastrada. Clique em <strong>+ Adicionar despesa</strong> para começar.
              </div>
            )}

            {orderedVehicleExpenseRows.map((row, idx) => (
              <div key={row.id} className={`grid ${essentialGrid} min-w-[620px] border-b border-[#ede2ce] ${idx % 2 === 0 ? "bg-white" : "bg-[#fdf8f0]"}`}>
                <div className={cellCls}>
                  <input aria-label="Data do gasto com veículo" type="date" value={row.date} onChange={(event) => updateVehicleExpenseRow(row.id, { date: event.target.value })} className={inputCls} />
                </div>
                <div className={cellCls}>
                  {PERSONAL_FIXED_VEHICLE_EXPENSES.includes(row.description) ? (
                    <span className="font-medium text-[#38291f]">{row.description}</span>
                  ) : (
                    <input aria-label="Descrição do gasto com veículo" type="text" value={row.description} onChange={(event) => updateVehicleExpenseRow(row.id, { description: event.target.value })} placeholder="Ex.: combustível, manutenção" className={inputCls} />
                  )}
                </div>
                <div className={`${cellCls} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-xs text-[#94a3b8]">R$</span>
                    <input aria-label="Valor do gasto com veículo" type="text" inputMode="decimal" value={row.value} onFocus={(event) => event.target.select()} onChange={(event) => updateVehicleExpenseRow(row.id, { value: sanitizeCurrencyInput(event.target.value) })} onBlur={(event) => updateVehicleExpenseRow(row.id, { value: toAccountingInput(event.target.value) })} placeholder="0,00" className="w-24 bg-transparent text-right font-semibold text-[#dc2626] outline-none focus:bg-[#fffdf7]" />
                  </div>
                </div>
                <div className="flex items-center justify-center px-1">
                  <button type="button" aria-label={`Excluir despesa de veículo ${row.description || "sem descrição"}`} onClick={() => removeVehicleExpenseRow(row.id)} className="grid size-6 place-items-center rounded-full text-[#c9b89a] transition hover:bg-[#fff1f2] hover:text-[#dc2626]">
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className={`grid ${essentialGrid} min-w-[620px] border-t-2 border-[#e8d9be] bg-[#fdf8f0]`}>
              <div className="col-span-2 px-3 py-3 text-center text-sm font-bold uppercase tracking-[0.2em] text-[#38291f]">TOTAL</div>
              <div className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(vehicleExpenseTotal)}</div>
              <div />
            </div>
          </div>

          <button type="button" onClick={addVehicleExpenseRow} className="mt-4 flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105">
            <Plus className="size-4" /> Adicionar despesa
          </button>
        </section>
      )}

      {isPersonal && (
        <section className="mt-2">
          <h3 className="text-2xl font-semibold text-[#38291f]">GASTOS MARMITAS</h3>
          <p className="mt-1 text-sm text-[#7f6a51]">Registre as despesas com marmitas do mês.</p>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <div className="grid grid-cols-[130px_1fr_140px_36px] min-w-[620px] border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white">
              <div className="px-3 py-3">Data</div>
              <div className="px-3 py-3">Descrição</div>
              <div className="px-3 py-3 text-right">Valor</div>
              <div className="px-2 py-3" />
            </div>

            {orderedMealExpenseRows.length === 0 && (
              <div className="min-w-[620px] px-4 py-8 text-center text-sm text-[#a88c6a]">
                Nenhuma despesa cadastrada. Clique em <strong>+ Adicionar despesa</strong> para começar.
              </div>
            )}

            {orderedMealExpenseRows.map((row, index) => (
              <div key={row.id} className={`grid grid-cols-[130px_1fr_140px_36px] min-w-[620px] border-b border-[#ede2ce] ${index % 2 === 0 ? "bg-white" : "bg-[#fdf8f0]"}`}>
                <div className={cellCls}>
                  <input aria-label="Data do gasto com marmita" type="date" value={row.date} onChange={(event) => updateMealExpenseRow(row.id, { date: event.target.value })} className={inputCls} />
                </div>
                <div className={cellCls}>
                  <input aria-label="Descrição do gasto com marmita" type="text" value={row.description} onChange={(event) => updateMealExpenseRow(row.id, { description: event.target.value })} placeholder="Ex.: marmitas da semana" className={inputCls} />
                </div>
                <div className={`${cellCls} text-right`}>
                  <div className="flex items-center justify-end gap-1">
                    <span className="text-xs text-[#94a3b8]">R$</span>
                    <input aria-label="Valor do gasto com marmita" type="text" inputMode="decimal" value={row.value} onFocus={(event) => event.target.select()} onChange={(event) => updateMealExpenseRow(row.id, { value: sanitizeCurrencyInput(event.target.value) })} onBlur={(event) => updateMealExpenseRow(row.id, { value: toAccountingInput(event.target.value) })} placeholder="0,00" className="w-24 bg-transparent text-right font-semibold text-[#dc2626] outline-none focus:bg-[#fffdf7]" />
                  </div>
                </div>
                <div className="flex items-center justify-center px-1">
                  <button type="button" aria-label={`Excluir despesa de marmita ${row.description || "sem descrição"}`} onClick={() => removeMealExpenseRow(row.id)} className="grid size-6 place-items-center rounded-full text-[#c9b89a] transition hover:bg-[#fff1f2] hover:text-[#dc2626]">
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className="grid grid-cols-[130px_1fr_140px_36px] min-w-[620px] border-t-2 border-[#e8d9be] bg-[#fdf8f0]">
              <div className="col-span-2 px-3 py-3 text-center text-sm font-bold uppercase tracking-[0.2em] text-[#38291f]">TOTAL</div>
              <div className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(mealExpenseTotal)}</div>
              <div />
            </div>
          </div>

          <button type="button" onClick={addMealExpenseRow} className="mt-4 flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105">
            <Plus className="size-4" /> Adicionar despesa
          </button>
        </section>
      )}

      {isPersonal && (
        <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="mt-1 text-2xl font-semibold text-[#38291f]">PARCELADOS CNPJ</h3>
              <p className="mt-1 text-xs text-[#8e7358]">Sem parcelas iniciais.</p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
            <div className={`grid ${secondaryGridRowCls} border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
              <div className="px-3 py-3">Produtos</div>
              <div className="px-3 py-3 text-right">Valor</div>
              <div className="px-3 py-3 text-center">Qtd. parcela</div>
              <div className="px-3 py-3 text-center">Mês da 1ª parcela</div>
              {secondaryMonthKeys.map((monthKey) => (
                <div key={monthKey} className="px-3 py-3 text-center">{secondaryMonthLabels[monthKey]}</div>
              ))}
              <div className="px-2 py-3" />
            </div>

            {orderedSecondaryRows.length === 0 && (
              <div className="min-w-[2900px] px-4 py-8 text-center text-sm text-[#a88c6a]">
                Nenhum parcelamento. Clique em <strong>+ Adicionar despesa</strong> para começar.
              </div>
            )}

            {orderedSecondaryRows.map((row, idx) => (
              <div
                key={row.id}
                onClick={() => setSecondaryEditId(row.id)}
                onBlurCapture={(e) => {
                  const nextTarget = e.relatedTarget as Node | null;
                  if (nextTarget && e.currentTarget.contains(nextTarget)) return;
                  releaseSecondaryPendingRow(row.id);
                }}
                className={`grid ${secondaryGridRowCls} border-b border-[#ede2ce] transition-colors ${secondaryEditId === row.id ? "bg-[#fffdf7]" : idx % 2 === 0 ? "bg-white hover:bg-[#fffdf7]" : "bg-[#fdf8f0] hover:bg-[#fffdf7]"} cursor-pointer`}
              >
                <div className={cellCls}>
                  <input
                    placeholder="Produto"
                    value={row.product}
                    onChange={(e) => { e.stopPropagation(); updateSecondaryRow(row.id, { product: e.target.value }); }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      e.stopPropagation();
                      (e.target as HTMLInputElement).blur();
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={inputCls}
                  />
                </div>

                <div className={`${cellCls} text-right`}>
                  <input
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={row.amount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      e.stopPropagation();
                      updateSecondaryRow(row.id, { amount: sanitizeCurrencyInput(e.target.value) });
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      e.stopPropagation();
                      const target = e.target as HTMLInputElement;
                      const formatted = toAccountingInput(target.value);
                      updateSecondaryRow(row.id, { amount: formatted });
                      applyInstallmentDistribution(row.id, { strategy: "fromTotal", amount: formatted });
                      target.blur();
                    }}
                    onBlur={(e) => {
                      e.stopPropagation();
                      const formatted = toAccountingInput(e.target.value);
                      updateSecondaryRow(row.id, { amount: formatted });
                      applyInstallmentDistribution(row.id, { strategy: "fromTotal", amount: formatted });
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={`${inputCls} w-full text-right font-semibold text-[#dc2626]`}
                  />
                </div>

                <div className={`${cellCls} text-center`}>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={row.installmentCount}
                    onChange={(e) => {
                      e.stopPropagation();
                      const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 2);
                      updateSecondaryRow(row.id, { installmentCount: digitsOnly });
                    }}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault();
                      e.stopPropagation();
                      applyInstallmentDistribution(row.id);
                      (e.target as HTMLInputElement).blur();
                    }}
                    onBlur={() => applyInstallmentDistribution(row.id)}
                    onClick={(e) => e.stopPropagation()}
                    className={`${inputCls} w-full text-center font-semibold`}
                  />
                </div>

                <div className={`${cellCls} text-center`}>
                  <select
                    value={row.startMonth}
                    onChange={(e) => {
                      e.stopPropagation();
                      const selected = e.target.value as (typeof secondaryMonthKeys)[number] | "";
                      updateSecondaryRow(row.id, { startMonth: selected });
                      if (selected) applyInstallmentDistribution(row.id, { startMonth: selected });
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={`${inputCls} text-center font-semibold`}
                  >
                    <option value="">Selecione</option>
                    {secondaryMonthKeys.map((monthKey) => (
                      <option key={monthKey} value={monthKey}>{secondaryMonthLabels[monthKey]}</option>
                    ))}
                  </select>
                </div>

                {secondaryMonthKeys.map((monthKey) => (
                  <div key={monthKey} className={`${cellCls} text-right`}>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={row[monthKey]}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        e.stopPropagation();
                        updateSecondaryRow(row.id, { [monthKey]: sanitizeCurrencyInput(e.target.value) } as Partial<SecondaryMonthlyTx>);
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        e.stopPropagation();
                        const target = e.target as HTMLInputElement;
                        const formatted = toAccountingInput(target.value);
                        updateSecondaryRow(row.id, {
                          startMonth: monthKey,
                          [monthKey]: formatted,
                        } as Partial<SecondaryMonthlyTx>);
                        applyInstallmentDistribution(row.id, {
                          strategy: "fromInstallment",
                          startMonth: monthKey,
                          installmentValue: formatted,
                        });
                        target.blur();
                      }}
                      onBlur={(e) => {
                        e.stopPropagation();
                        const formatted = toAccountingInput(e.target.value);
                        updateSecondaryRow(row.id, {
                          startMonth: monthKey,
                          [monthKey]: formatted,
                        } as Partial<SecondaryMonthlyTx>);
                        applyInstallmentDistribution(row.id, {
                          strategy: "fromInstallment",
                          startMonth: monthKey,
                          installmentValue: formatted,
                        });
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`${inputCls} w-full text-right font-semibold text-[#dc2626]`}
                    />
                  </div>
                ))}

                <div className="flex items-center justify-center px-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); removeSecondaryRow(row.id); }}
                    className="grid size-6 place-items-center rounded-full text-[#c9b89a] hover:bg-[#fff1f2] hover:text-[#dc2626] transition"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}

            <div className={`grid ${secondaryGridRowCls} bg-[#fdf8f0] border-t-2 border-[#e8d9be]`}>
              <div className="px-3 py-3 text-sm font-bold uppercase tracking-[0.2em] text-[#38291f] text-center">
                TOTAL
              </div>
              <div className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(secondaryAmountTotal)}</div>
              <div className="px-3 py-3" />
              <div className="px-3 py-3" />
              {secondaryMonthKeys.map((monthKey) => (
                <div key={monthKey} className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(secondaryMonthTotals[monthKey])}</div>
              ))}
              <div>
                <span className="sr-only">Ações</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={addSecondaryRow}
            className="mt-4 flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105"
          >
            <Plus className="size-4" /> Adicionar despesa
          </button>

          <div className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="mt-1 text-2xl font-semibold text-[#38291f]">PARCELADOS</h3>
                <p className="mt-1 text-xs text-[#8e7358]">Sem parcelas iniciais.</p>
              </div>
            </div>

            <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e8d9be] bg-white shadow-sm">
              <div className={`grid ${secondaryGridRowCls} border-b-2 border-[#7b3a1a] bg-[#7b3a1a] text-xs font-bold uppercase tracking-[0.16em] text-white`}>
                <div className="px-3 py-3">Produtos</div>
                <div className="px-3 py-3 text-right">Valor</div>
                <div className="px-3 py-3 text-center">Qtd. parcela</div>
                <div className="px-3 py-3 text-center">Mês da 1ª parcela</div>
                {secondaryMonthKeys.map((monthKey) => (
                  <div key={monthKey} className="px-3 py-3 text-center">{secondaryMonthLabels[monthKey]}</div>
                ))}
                <div className="px-2 py-3" />
              </div>

              {orderedTertiaryRows.length === 0 && (
                <div className="min-w-[2900px] px-4 py-8 text-center text-sm text-[#a88c6a]">
                  Nenhum parcelamento. Clique em <strong>+ Adicionar despesa</strong> para começar.
                </div>
              )}

              {orderedTertiaryRows.map((row, idx) => (
                <div
                  key={row.id}
                  onClick={() => setTertiaryEditId(row.id)}
                  onBlurCapture={(e) => {
                    const nextTarget = e.relatedTarget as Node | null;
                    if (nextTarget && e.currentTarget.contains(nextTarget)) return;
                    releaseTertiaryPendingRow(row.id);
                  }}
                  className={`grid ${secondaryGridRowCls} border-b border-[#ede2ce] transition-colors ${tertiaryEditId === row.id ? "bg-[#fffdf7]" : idx % 2 === 0 ? "bg-white hover:bg-[#fffdf7]" : "bg-[#fdf8f0] hover:bg-[#fffdf7]"} cursor-pointer`}
                >
                  <div className={cellCls}>
                    <input
                      placeholder="Produto"
                      value={row.product}
                      onChange={(e) => { e.stopPropagation(); updateTertiaryRow(row.id, { product: e.target.value }); }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        e.stopPropagation();
                        (e.target as HTMLInputElement).blur();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={inputCls}
                    />
                  </div>

                  <div className={`${cellCls} text-right`}>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      value={row.amount}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        e.stopPropagation();
                        updateTertiaryRow(row.id, { amount: sanitizeCurrencyInput(e.target.value) });
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        e.stopPropagation();
                        const target = e.target as HTMLInputElement;
                        const formatted = toAccountingInput(target.value);
                        updateTertiaryRow(row.id, { amount: formatted });
                        applyTertiaryInstallmentDistribution(row.id, { strategy: "fromTotal", amount: formatted });
                        target.blur();
                      }}
                      onBlur={(e) => {
                        e.stopPropagation();
                        const formatted = toAccountingInput(e.target.value);
                        updateTertiaryRow(row.id, { amount: formatted });
                        applyTertiaryInstallmentDistribution(row.id, { strategy: "fromTotal", amount: formatted });
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`${inputCls} w-full text-right font-semibold text-[#dc2626]`}
                    />
                  </div>

                  <div className={`${cellCls} text-center`}>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0"
                      value={row.installmentCount}
                      onChange={(e) => {
                        e.stopPropagation();
                        const digitsOnly = e.target.value.replace(/\D/g, "").slice(0, 2);
                        updateTertiaryRow(row.id, { installmentCount: digitsOnly });
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== "Enter") return;
                        e.preventDefault();
                        e.stopPropagation();
                        applyTertiaryInstallmentDistribution(row.id);
                        (e.target as HTMLInputElement).blur();
                      }}
                      onBlur={() => applyTertiaryInstallmentDistribution(row.id)}
                      onClick={(e) => e.stopPropagation()}
                      className={`${inputCls} w-full text-center font-semibold`}
                    />
                  </div>

                  <div className={`${cellCls} text-center`}>
                    <select
                      value={row.startMonth}
                      onChange={(e) => {
                        e.stopPropagation();
                        const selected = e.target.value as (typeof secondaryMonthKeys)[number] | "";
                        updateTertiaryRow(row.id, { startMonth: selected });
                        if (selected) applyTertiaryInstallmentDistribution(row.id, { startMonth: selected });
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`${inputCls} text-center font-semibold`}
                    >
                      <option value="">Selecione</option>
                      {secondaryMonthKeys.map((monthKey) => (
                        <option key={monthKey} value={monthKey}>{secondaryMonthLabels[monthKey]}</option>
                      ))}
                    </select>
                  </div>

                  {secondaryMonthKeys.map((monthKey) => (
                    <div key={monthKey} className={`${cellCls} text-right`}>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={row[monthKey]}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => {
                          e.stopPropagation();
                          updateTertiaryRow(row.id, { [monthKey]: sanitizeCurrencyInput(e.target.value) } as Partial<SecondaryMonthlyTx>);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter") return;
                          e.preventDefault();
                          e.stopPropagation();
                          const target = e.target as HTMLInputElement;
                          const formatted = toAccountingInput(target.value);
                          updateTertiaryRow(row.id, {
                            startMonth: monthKey,
                            [monthKey]: formatted,
                          } as Partial<SecondaryMonthlyTx>);
                          applyTertiaryInstallmentDistribution(row.id, {
                            strategy: "fromInstallment",
                            startMonth: monthKey,
                            installmentValue: formatted,
                          });
                          target.blur();
                        }}
                        onBlur={(e) => {
                          e.stopPropagation();
                          const formatted = toAccountingInput(e.target.value);
                          updateTertiaryRow(row.id, {
                            startMonth: monthKey,
                            [monthKey]: formatted,
                          } as Partial<SecondaryMonthlyTx>);
                          applyTertiaryInstallmentDistribution(row.id, {
                            strategy: "fromInstallment",
                            startMonth: monthKey,
                            installmentValue: formatted,
                          });
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className={`${inputCls} w-full text-right font-semibold text-[#dc2626]`}
                      />
                    </div>
                  ))}

                  <div className="flex items-center justify-center px-1">
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); removeTertiaryRow(row.id); }}
                      className="grid size-6 place-items-center rounded-full text-[#c9b89a] hover:bg-[#fff1f2] hover:text-[#dc2626] transition"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              <div className={`grid ${secondaryGridRowCls} bg-[#fdf8f0] border-t-2 border-[#e8d9be]`}>
                <div className="px-3 py-3 text-sm font-bold uppercase tracking-[0.2em] text-[#38291f] text-center">
                  TOTAL
                </div>
                <div className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(tertiaryAmountTotal)}</div>
                <div className="px-3 py-3" />
                <div className="px-3 py-3" />
                {secondaryMonthKeys.map((monthKey) => (
                  <div key={monthKey} className="px-3 py-3 text-right text-sm font-bold text-[#dc2626]">{fmtBRL(tertiaryMonthTotals[monthKey])}</div>
                ))}
                <div>
                  <span className="sr-only">Ações</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={addTertiaryRow}
              className="mt-4 flex w-fit items-center gap-2 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-5 py-2.5 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow transition hover:brightness-105"
            >
              <Plus className="size-4" /> Adicionar despesa
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// ── Fim Planilha ─────────────────────────────────────────────────

function OverviewView({ events, agendaError, agendaLoading }: {
  events: GoogleEvent[];
  agendaError: string | null;
  agendaLoading: boolean;
}) {
  return <OverviewDashboard events={events} agendaError={agendaError} agendaLoading={agendaLoading} />;
}

const categoryLabels: Record<ExpenseCategory, string> = {
  funcionarios: "Funcionários",
  aluguel: "Aluguel",
  agua: "Água",
  luz: "Luz",
  internet: "Internet",
  compras: "Compras aleatórias",
};

const expensesStorageKey = "bronzeup_admin_expenses";
const personalExpensesStorageKey = "bronzeup_personal_expenses";
const clinicFinanceGoalsStorageKey = "bronzeup_clinic_finance_goals_by_month";
const personalClinicRowsByMonthKey = "bronzeup_personal_clinic_rows_by_month";
const personalClinicCategoriesKey = "bronzeup_personal_clinic_categories";
const personalClinicProtocolsKey = "bronzeup_personal_clinic_protocols";
const personalNonEssentialRowsByMonthKey = "bronzeup_personal_non_essential_rows_by_month";
const personalExtraExpenseRowsByMonthKey = "bronzeup_personal_extra_expenses_by_month";
const personalVehicleExpenseRowsByMonthKey = "bronzeup_personal_vehicle_expenses_by_month";
const personalMealExpenseRowsByMonthKey = "bronzeup_personal_meal_expenses_by_month";
const personalSecondaryRowsByMonthKey = "bronzeup_personal_secondary_rows_by_month";
const personalTertiaryRowsByMonthKey = "bronzeup_personal_tertiary_rows_by_month";
const msgTemplatesKey = "bronzeup_msg_templates";
const msgSentKey = "bronzeup_msg_sent";

const defaultTemplates = {
  confirmacao: "Olá, {nome}! 😊 Gostaria de confirmar seu agendamento na *Bronze Up*:\n\n📅 *Data:* {data}\n⏰ *Horário:* {horario}\n💆 *Serviço:* {servico}\n\nAguardamos você! 🤎",
  presenca: "Olá, {nome}! Passando para lembrar que seu agendamento na *Bronze Up* é hoje às *{horario}*. Te esperamos! 🤎✨",
  posSessao: "Olá, {nome}! Esperamos que tenha amado o resultado do seu bronzeamento! 😍\n\nFique à vontade para compartilhar sua experiência e voltar sempre que quiser. Será um prazer te atender novamente! 🤎",
};

type MsgSent = Record<string, { confirmacao?: boolean; presenca?: boolean; posSessao?: boolean }>;

function readMsgTemplates() {
  if (typeof window === "undefined") return defaultTemplates;
  try {
    const s = window.localStorage.getItem(msgTemplatesKey);
    return s ? JSON.parse(s) : defaultTemplates;
  } catch { return defaultTemplates; }
}

function readMsgSent(): MsgSent {
  if (typeof window === "undefined") return {};
  try {
    const s = window.localStorage.getItem(msgSentKey);
    return s ? JSON.parse(s) : {};
  } catch { return {}; }
}

function readStorage<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T[]) : [];
  } catch {
    return [];
  }
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
}

// Horários de trabalho da clínica (sem exibição no modal)
function getMonthCalendar(year: number, month: number) {
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = firstDay.getDay() === 0 ? 6 : firstDay.getDay() - 1;
  const cells: Array<number | null> = Array.from({ length: leading }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function NavItem({ icon: Icon, label, view, active, onClick }: {
  icon: React.ElementType; label: string; view: View; active: boolean; onClick: (v: View) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(view)}
      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-left transition-all duration-200 ${
        active
          ? "border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] text-[#2a1a06] shadow-[0_8px_22px_rgba(183,126,47,.28)]"
          : "border border-transparent text-[#6f5b42] hover:border-[#efe0cb] hover:bg-[#fcf8f2]"
      }`}
    >
      <Icon className="size-4 shrink-0" />
      {label}
    </button>
  );
}

function FinanceView({ storageKey, title, subtitle }: { storageKey: string; title: string; subtitle: string }) {
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [form, setForm] = useState({
    category: "funcionarios" as ExpenseCategory,
    description: "",
    value: "",
    date: new Date().toISOString().slice(0, 10),
  });
  const [notice, setNotice] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => { setExpenses(readStorage<ExpenseEntry>(storageKey)); }, [storageKey]);

  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem(storageKey, JSON.stringify(expenses));
  }, [expenses, storageKey]);

  const summaries = useMemo(() => {
    return expenses.reduce(
      (acc, item) => { acc[item.category] += item.value; acc.total += item.value; return acc; },
      { funcionarios: 0, aluguel: 0, agua: 0, luz: 0, internet: 0, compras: 0, total: 0 } as Record<ExpenseCategory | "total", number>,
    );
  }, [expenses]);

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.description.trim() || !form.value) { setNotice({ ok: false, msg: "Preencha descrição e valor." }); return; }
    const val = Number(form.value);
    if (Number.isNaN(val) || val <= 0) { setNotice({ ok: false, msg: "Valor deve ser maior que zero." }); return; }
    setExpenses((prev) => [{ id: Date.now(), category: form.category, description: form.description.trim(), value: val, date: form.date }, ...prev]);
    setForm({ category: "funcionarios", description: "", value: "", date: new Date().toISOString().slice(0, 10) });
    setNotice({ ok: true, msg: "Despesa cadastrada." });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">{subtitle}</p>
        <h2 className="mt-1 text-3xl font-semibold text-[#38291f]">{title}</h2>
      </div>

      {notice && (
        <div className={`rounded-2xl border px-4 py-3 text-sm ${notice.ok ? "border-[#cfe7c8] bg-[#f3fbf1] text-[#356a31]" : "border-[#f2d1cb] bg-[#fff5f3] text-[#a14b3d]"}`}>
          {notice.msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Resumo</p>
              <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Total geral</h3>
            </div>
            <div className="rounded-full bg-[#f5ebdd] px-4 py-2 text-sm font-semibold text-[#7a5620]">{formatCurrency(summaries.total)}</div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {Object.entries(categoryLabels).map(([key, label]) => (
              <div key={key} className="rounded-2xl border border-[#efe0cb] bg-[#fcf8f2] p-4">
                <p className="text-sm font-semibold text-[#6f5b42]">{label}</p>
                <p className="mt-1 text-lg font-semibold text-[#38291f]">{formatCurrency(summaries[key as ExpenseCategory] || 0)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Cadastrar despesa</p>
          <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Novo lançamento</h3>
          <form onSubmit={handleAdd} className="mt-5 grid gap-4">
            <div className="grid gap-2">
              <label htmlFor={`cat-${storageKey}`} className="text-xs font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">Categoria</label>
              <select id={`cat-${storageKey}`} value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as ExpenseCategory }))} className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-3 text-base text-[#2d2016] outline-none focus:border-[#b7802c]">
                {Object.entries(categoryLabels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <div className="grid gap-2">
              <label htmlFor={`desc-${storageKey}`} className="text-xs font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">Descrição</label>
              <input id={`desc-${storageKey}`} type="text" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Ex.: Folha de pagamento" className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-3 text-base text-[#2d2016] outline-none focus:border-[#b7802c]" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <label htmlFor={`val-${storageKey}`} className="text-xs font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">Valor (R$)</label>
                <input id={`val-${storageKey}`} type="number" min="0" step="0.01" value={form.value} onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))} placeholder="0,00" className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-3 text-base text-[#2d2016] outline-none focus:border-[#b7802c]" />
              </div>
              <div className="grid gap-2">
                <label htmlFor={`date-${storageKey}`} className="text-xs font-semibold uppercase tracking-[0.24em] text-[#6f5b42]">Data</label>
                <input id={`date-${storageKey}`} type="date" value={form.date} onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))} className="rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-3 text-base text-[#2d2016] outline-none focus:border-[#b7802c]" />
              </div>
            </div>
            <button type="submit" className="rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-4 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow-[0_10px_30px_rgba(183,126,47,0.28)] transition hover:brightness-105">
              Adicionar despesa
            </button>
          </form>
        </div>
      </div>

      <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Lançamentos</p>
        <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Histórico</h3>
        <div className="mt-5 space-y-3">
          {expenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#d8c09c] bg-[#fcf8f2] p-6 text-center text-sm text-[#7f6a51]">Nenhuma despesa registrada ainda.</div>
          ) : (
            expenses.map((item) => (
              <div key={item.id} className="flex flex-col gap-1 rounded-2xl border border-[#efe0cb] bg-[#fcf8f2] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-[#38291f]">{item.description}</p>
                  <p className="text-sm text-[#7f6a51]">{categoryLabels[item.category]} · {item.date}</p>
                </div>
                <p className="text-lg font-semibold text-[#b7802c]">{formatCurrency(item.value)}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

type GoogleEvent = { id: string; title: string; start: string; end: string; description?: string; status?: string };

function useGoogleEvents(month?: string, enabled = true, includeHistory: boolean | "all" = false) {
  const [events, setEvents] = useState<GoogleEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!enabled) {
      setEvents([]);
      setError(null);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const query = month
      ? `?month=${encodeURIComponent(month)}${includeHistory ? `&history=${includeHistory === "all" ? "all" : "true"}` : ""}`
      : "";
    fetch(`/api/agenda${query}`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || data.error) throw new Error(data.error ?? `Erro HTTP ${response.status}`);
        setEvents(data.events ?? []);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError(cause instanceof Error ? cause.message : "Não foi possível conectar com a API.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [enabled, includeHistory, month]);

  return { events, error, loading };
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [view, setView] = useState<View>("agenda");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [msgTemplates, setMsgTemplates] = useState(defaultTemplates);
  const [msgSent, setMsgSent] = useState<MsgSent>({});
  const [templatesSaved, setTemplatesSaved] = useState(false);
  const { events: googleEvents, error: googleError, loading: googleLoading } = useGoogleEvents();

  const today = new Date();
  const currentMonth = today.getMonth();
  const currentYear = today.getFullYear();
  const monthDays = getMonthCalendar(currentYear, currentMonth);
  const monthLabel = today.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  // Estado do modal de dia
  const [selectedDay, setSelectedDay] = useState<{ day: number; events: typeof googleEvents } | null>(null);

  useEffect(() => {
    setMsgTemplates(readMsgTemplates());
    setMsgSent(readMsgSent());
  }, []);

  function saveMsgSent(next: MsgSent) {
    setMsgSent(next);
    if (typeof window !== "undefined") window.localStorage.setItem(msgSentKey, JSON.stringify(next));
  }

  function toggleSent(eventId: string, type: keyof MsgSent[string]) {
    const current = msgSent[eventId] ?? {};
    saveMsgSent({ ...msgSent, [eventId]: { ...current, [type]: !current[type] } });
  }

  function saveTemplates() {
    if (typeof window !== "undefined") window.localStorage.setItem(msgTemplatesKey, JSON.stringify(msgTemplates));
    setTemplatesSaved(true);
    setTimeout(() => setTemplatesSaved(false), 2500);
  }

  function buildMsg(template: string, eventTitle: string, date: string, time: string) {
    const nome = eventTitle.split(" ")[0];
    return template
      .replace(/\{nome\}/g, nome)
      .replace(/\{servico\}/g, eventTitle)
      .replace(/\{data\}/g, date)
      .replace(/\{horario\}/g, time);
  }

  async function handleLogout() {
    setLogoutError(null);
    try {
      const response = await fetch("/api/admin/login", { method: "DELETE" });
      if (!response.ok) {
        setLogoutError("Não foi possível encerrar a sessão. Tente novamente.");
        return;
      }
      router.replace("/administracao");
    } catch {
      setLogoutError("Não foi possível conectar ao servidor para encerrar a sessão.");
    }
  }

  const viewTitles: Record<View, string> = {
    agenda: "Agenda da Clínica",
    "financas-clinica": "Finanças da Clínica",
    "financas-pessoais": "Finanças Pessoais",
    "visao-geral": "Visão Geral",
    rentabilidade: "Rentabilidade por Protocolo",
    senha: "Alterar Senha",
    mensagens: "Templates de Mensagens",
    equipe: "Acesso da equipe",
  };

  const navItems: { icon: React.ElementType; label: string; view: View }[] = [
    { icon: CalendarDays, label: "Agenda", view: "agenda" },
    { icon: LayoutDashboard, label: "Lançamentos", view: "financas-clinica" },
    { icon: TrendingUp, label: "Finanças Pessoais", view: "financas-pessoais" },
    { icon: LayoutDashboard, label: "Visão Geral", view: "visao-geral" },
    { icon: Scale, label: "Rentabilidade", view: "rentabilidade" },
    { icon: UserRoundPlus, label: "Acesso da equipe", view: "equipe" },
    { icon: Lock, label: "Alterar senha", view: "senha" },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-[linear-gradient(135deg,#f8f5f0_0%,#ede5d8_100%)] text-[#2d2016]">

      {sidebarOpen && (
        <div className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`
        fixed inset-y-0 left-0 z-30 flex w-68 flex-col border-r border-[#e4cfab] bg-white shadow-[8px_0_40px_rgba(56,41,31,0.1)] transition-transform duration-300
        lg:static lg:z-auto lg:w-64 lg:translate-x-0 lg:shadow-none
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
      `}>
        <div className="flex items-center justify-between border-b border-[#efe0cb] px-6 py-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Bronze Up</p>
            <p className="text-base font-semibold text-[#38291f]">Administração</p>
          </div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="grid size-8 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2] lg:hidden">
            <X className="size-4" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4">
          <p className="mb-2 px-4 text-[10px] font-semibold uppercase tracking-[0.28em] text-[#b7802c]">Menu principal</p>
          {navItems.map((item) => (
            <NavItem key={item.view} icon={item.icon} label={item.label} view={item.view} active={view === item.view} onClick={(v) => { setView(v); setSidebarOpen(false); }} />
          ))}
        </nav>

        <div className="border-t border-[#efe0cb] p-4 space-y-1">
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-[#f2dfb6] text-xs font-bold text-[#6a4a1d]">M</div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#38291f]">Matheus</p>
              <p className="text-xs text-[#8e7358]">Administrador</p>
            </div>
          </div>
          <Link href="/" className="flex items-center gap-3 rounded-2xl border border-transparent px-4 py-2.5 text-sm font-semibold text-[#6f5b42] hover:border-[#efe0cb] hover:bg-[#fcf8f2] transition-all">
            <User className="size-4 shrink-0" /> Ir para o site
          </Link>
          <button type="button" onClick={handleLogout} className="flex w-full items-center gap-3 rounded-2xl border border-transparent px-4 py-2.5 text-sm font-semibold text-[#a14b3d] hover:border-[#f2d1cb] hover:bg-[#fff5f3] transition-all">
            <LogOut className="size-4 shrink-0" /> Sair
          </button>
          {logoutError && <p role="alert" className="px-4 text-xs text-[#a14b3d]">{logoutError}</p>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-center gap-4 border-b border-[#e4cfab] bg-white/90 px-5 py-4 backdrop-blur-sm lg:px-8">
          <button type="button" onClick={() => setSidebarOpen(true)} className="grid size-9 place-items-center rounded-xl border border-[#e4cfab] text-[#7f6a51] hover:bg-[#fcf8f2] lg:hidden">
            <Menu className="size-4" />
          </button>
          <p className="min-w-0 flex-1 text-lg font-semibold text-[#38291f]">{viewTitles[view]}</p>
          <Link
            href="/portal-agendamentos"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#e4cfab] bg-white px-3 py-2 text-xs font-semibold text-[#6f5b42] transition hover:bg-[#fcf8f2] sm:px-4 sm:text-sm"
          >
            <CalendarDays className="size-4" />
            <span className="hidden sm:inline">Portal da agenda</span>
            <span className="sm:hidden">Portal</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setView("rentabilidade");
              setSidebarOpen(false);
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-3 py-2 text-xs font-bold text-[#2a1a06] shadow-[0_5px_16px_rgba(183,126,47,.2)] transition hover:brightness-105 sm:px-4 sm:text-sm"
          >
            <Scale className="size-4" />
            <span className="hidden sm:inline">Ver rentabilidade</span>
            <span className="sm:hidden">Rentabilidade</span>
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-5 lg:p-8">

          {view === "agenda" && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Agenda clínica</p>
                  <h2 className="mt-1 text-3xl font-semibold capitalize text-[#38291f]">{monthLabel}</h2>
                </div>
                {googleLoading && (
                  <span className="rounded-full bg-[#f5ebdd] px-3 py-1 text-xs font-semibold text-[#7a5620]">Sincronizando Google Calendar…</span>
                )}
                {!googleLoading && !googleError && googleEvents.length > 0 && (
                  <span className="rounded-full bg-[#e8f5e3] px-3 py-1 text-xs font-semibold text-[#356a31]">✓ {googleEvents.length} eventos do Google Calendar</span>
                )}
                {!googleLoading && googleError && (
                  <span className="rounded-full bg-[#fff5f3] px-3 py-1 text-xs font-semibold text-[#a14b3d]" title={googleError}>Google Calendar não configurado</span>
                )}
              </div>

              <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
                <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.07)]">
                  <div className="mb-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8e7358]">
                    {["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map((d) => (
                      <div key={d} className={`py-2 ${d === "Seg" || d === "Dom" ? "text-[#dc2626] opacity-70" : ""}`}>{d}</div>
                    ))}
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {monthDays.map((day, i) => {
                      const gApps = googleEvents.filter((e) => {
                        const d = new Date(e.start);
                        return d.getDate() === day && d.getMonth() === currentMonth && d.getFullYear() === currentYear;
                      });
                      const isToday = day === today.getDate();
                      // col 0 = Seg, col 6 = Dom
                      const col = i % 7;
                      const isOffDay = day !== null && (col === 0 || col === 6);
                      const dayOfWeek = day ? new Date(currentYear, currentMonth, day).getDay() : -1;
                      const isOffDayReal = day !== null && (dayOfWeek === 0 || dayOfWeek === 1);
                      return (
                        <div
                          key={`${day ?? "e"}-${i}`}
                          onClick={() => day && setSelectedDay({ day, events: gApps })}
                          className={`min-h-[80px] rounded-2xl border p-2 transition-all duration-150 ${day ? "cursor-pointer" : ""} ${
                            !day ? "border-transparent bg-transparent" :
                            isOffDayReal ? "border-[#fecaca] bg-[#fff1f2] hover:shadow-md" :
                            isToday ? "border-[#d0a253] bg-[#fff8ea] hover:shadow-md" :
                            "border-[#efe0cb] bg-[#fcf8f2] hover:border-[#b7802c] hover:shadow-md"
                          }`}
                        >
                          {day && (
                            <>
                              <span className={`flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                                isToday ? "bg-[#b7802c] text-white" :
                                isOffDayReal ? "text-[#dc2626]" :
                                "text-[#38291f]"
                              }`}>{day}</span>
                              {isOffDayReal && (
                                <span className="mt-1 block text-[9px] font-semibold leading-tight text-[#dc2626] opacity-80">Folga</span>
                              )}
                              {!isOffDayReal && (
                                <div className="mt-1 space-y-1">
                                  {gApps.map((e) => {
                                    const time = new Date(e.start).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
                                    return (
                                      <div key={e.id} className="rounded-lg bg-[#dbeafe] px-1.5 py-1 text-[10px] font-semibold leading-tight text-[#1e40af]" title={e.description}>
                                        {time} {e.title}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* legend */}
                  <div className="mt-4 flex flex-wrap gap-4 border-t border-[#efe0cb] pt-4 text-xs text-[#7f6a51]">
                    <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded bg-[#dbeafe]" /> Google Calendar</span>
                    <span className="flex items-center gap-1.5"><span className="inline-block size-3 rounded bg-[#fecaca]" /> Folga (Dom/Seg)</span>
                    <span className="flex items-center gap-1.5">Clique em um dia para ver os horários</span>
                  </div>
                </div>

                {/* Modal de detalhes do dia */}
                {selectedDay && (
                  <div className="fixed inset-0 z-40 flex items-center justify-center p-4" onClick={() => setSelectedDay(null)}>
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
                    <div className="relative w-full max-w-md rounded-[2rem] border border-[#e4cfab] bg-white p-6 shadow-[0_32px_80px_rgba(56,41,31,0.2)]" onClick={(e) => e.stopPropagation()}>
                      <div className="mb-5 flex items-center justify-between">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Detalhes do dia</p>
                          <h3 className="mt-1 text-xl font-semibold text-[#38291f]">
                            {String(selectedDay.day).padStart(2, "0")}/{String(currentMonth + 1).padStart(2, "0")}/{currentYear}
                          </h3>
                          {(() => { const dw = new Date(currentYear, currentMonth, selectedDay.day).getDay(); return (dw === 0 || dw === 1) ? <span className="mt-1 inline-block rounded-full bg-[#fff1f2] px-3 py-1 text-xs font-semibold text-[#dc2626]">Clínica fechada — dia de folga</span> : null; })()}
                        </div>
                        <button type="button" onClick={() => setSelectedDay(null)} className="grid size-8 place-items-center rounded-xl text-[#7f6a51] hover:bg-[#fcf8f2]">
                          <X className="size-4" />
                        </button>
                      </div>

                      {selectedDay.events.length > 0 && (
                        <div className="mb-5">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#b7802c]">Agendamentos</p>
                          <div className="space-y-3">
                            {selectedDay.events.map((e) => {
                              const time = new Date(e.start).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
                              const timeEnd = new Date(e.end).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
                              const dateStr = `${String(selectedDay.day).padStart(2,"0")}/${String(currentMonth+1).padStart(2,"0")}/${currentYear}`;
                              const sent = msgSent[e.id] ?? {};

                              const makeWaUrl = (template: string) =>
                                `https://wa.me/?text=${encodeURIComponent(buildMsg(template, e.title, dateStr, `${time} – ${timeEnd}`))}`;

                              const msgTypes: { key: keyof typeof sent; label: string; template: string; color: string; hoverColor: string }[] = [
                                { key: "presenca", label: "Confirmar presença", template: msgTemplates.presenca, color: "bg-[#0d9488]", hoverColor: "hover:bg-[#0f766e]" },
                                { key: "posSessao", label: "Pós-sessão", template: msgTemplates.posSessao, color: "bg-[#7c3aed]", hoverColor: "hover:bg-[#6d28d9]" },
                              ];

                              return (
                                <div key={e.id} className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-4">
                                  <div className="mb-3 flex items-start gap-3">
                                    <span className="shrink-0 text-sm font-bold text-[#1e40af]">{time}</span>
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-sm font-semibold text-[#1e40af]">{e.title}</p>
                                      {e.description && <p className="truncate text-xs text-[#3b82f6]">{e.description}</p>}
                                      <p className="text-xs text-[#93c5fd]">{time} – {timeEnd}</p>
                                    </div>
                                  </div>
                                  <div className="space-y-2 border-t border-[#bfdbfe] pt-3">
                                    {msgTypes.map(({ key, label, template, color, hoverColor }) => (
                                      <div key={key} className="flex items-center gap-2">
                                        <a
                                          href={makeWaUrl(template)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={label}
                                          className={`flex flex-1 items-center gap-2 rounded-xl ${color} ${hoverColor} px-3 py-2 text-xs font-semibold text-white shadow transition active:scale-95`}
                                        >
                                          <svg viewBox="0 0 24 24" className="size-4 shrink-0 fill-current"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg>
                                          {label}
                                        </a>
                                        <button
                                          type="button"
                                          onClick={() => toggleSent(e.id, key)}
                                          title={sent[key] ? "Marcar como não enviado" : "Marcar como enviado"}
                                          className="shrink-0 transition active:scale-95"
                                        >
                                          {sent[key]
                                            ? <CheckCircle2 className="size-6 text-[#16a34a]" />
                                            : <Circle className="size-6 text-[#94a3b8]" />
                                          }
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    </div>
                  </div>
                )}

                <div className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.07)]">
                  <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Próximos</p>
                  <h3 className="mt-1 text-xl font-semibold text-[#38291f]">Esta semana</h3>
                  <div className="mt-4 space-y-3">
                    {googleEvents.length === 0 && !googleLoading && (
                      <div className="rounded-2xl border border-dashed border-[#bfdbfe] bg-[#eff6ff] p-4 text-center text-sm text-[#60a5fa]">
                        Nenhum agendamento encontrado no Google Calendar.
                      </div>
                    )}
                    {googleEvents.slice(0, 6).map((e) => {
                      const d = new Date(e.start);
                      const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
                      const date = d.toLocaleDateString("pt-BR");
                      return (
                        <div key={e.id} className="rounded-2xl border border-[#bfdbfe] bg-[#eff6ff] p-4">
                          <p className="text-sm font-semibold text-[#1e40af]">{e.title}</p>
                          {e.description && <p className="mt-0.5 text-xs text-[#3b82f6]">{e.description}</p>}
                          <p className="mt-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#60a5fa]">{date} · {time}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === "financas-clinica" && <ClinicFinanceView panelTitle="Finanças da Clínica" />}

          {view === "financas-pessoais" && <ClinicFinanceView panelTitle="Finanças Pessoais" mode="personal" />}

          {view === "visao-geral" && <OverviewView events={googleEvents} agendaError={googleError} agendaLoading={googleLoading} />}

          {view === "rentabilidade" && <ProtocolProfitability />}

          {view === "equipe" && <StaffAccessPanel />}

          {view === "mensagens" && (
            <div className="mx-auto max-w-2xl flex flex-col gap-6">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">WhatsApp</p>
                <h2 className="mt-1 text-3xl font-semibold text-[#38291f]">Templates de mensagens</h2>
                <p className="mt-2 text-sm text-[#7f6a51]">Use <code className="rounded bg-[#f5ebdd] px-1">{"{nome}"}</code>, <code className="rounded bg-[#f5ebdd] px-1">{"{data}"}</code>, <code className="rounded bg-[#f5ebdd] px-1">{"{horario}"}</code> e <code className="rounded bg-[#f5ebdd] px-1">{"{servico}"}</code> para personalizar.</p>
              </div>

              {templatesSaved && (
                <div className="rounded-2xl border border-[#cfe7c8] bg-[#f3fbf1] px-4 py-3 text-sm text-[#356a31]">
                  Templates salvos com sucesso.
                </div>
              )}

              <div className="flex flex-col gap-5">
                {([
                  { key: "presenca" as const, label: "Confirmar presença", color: "text-[#0d9488]", description: "Enviada no dia do atendimento como lembrete." },
                  { key: "posSessao" as const, label: "Mensagem pós-sessão", color: "text-[#7c3aed]", description: "Enviada após o atendimento ser concluído." },
                ]).map(({ key, label, color, description }) => (
                  <div key={key} className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 shadow-[0_18px_55px_rgba(56,41,31,0.06)]">
                    <p className={`text-xs font-semibold uppercase tracking-[0.28em] ${color}`}>{label}</p>
                    <p className="mt-0.5 text-xs text-[#8e7358]">{description}</p>
                    <textarea
                      rows={5}
                      value={msgTemplates[key]}
                      onChange={(ev) => setMsgTemplates((p) => ({ ...p, [key]: ev.target.value }))}
                      className="mt-3 w-full resize-none rounded-2xl border border-[#d9c5a2] bg-[#fcf8f2] px-4 py-3 text-sm leading-relaxed text-[#2d2016] outline-none focus:border-[#b7802c]"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={saveTemplates}
                  className="rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-6 py-3 text-sm font-semibold uppercase tracking-[0.2em] text-[#2a1a06] shadow-[0_10px_30px_rgba(183,126,47,0.28)] transition hover:brightness-105"
                >
                  Salvar templates
                </button>
              </div>
            </div>
          )}

          {view === "senha" && (
            <div className="mx-auto max-w-lg flex flex-col gap-6">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.3em] text-[#b7802c]">Segurança</p>
                <h2 className="mt-1 text-3xl font-semibold text-[#38291f]">Alterar senha</h2>
              </div>
              <p className="rounded-[1.6rem] border border-[#e7d1ab] bg-white p-6 text-sm leading-6 text-[#6f5b42] shadow-[0_18px_55px_rgba(56,41,31,0.08)]">
                A senha é gerenciada nas variáveis seguras do servidor e não fica salva neste navegador. Para trocá-la, atualize a variável <code>BRONZEUP_ADMIN_PASSWORD</code> na configuração do ambiente e reinicie ou publique novamente o aplicativo.
              </p>
            </div>
          )}

        </main>
      </div>
    </div>
  );
}
