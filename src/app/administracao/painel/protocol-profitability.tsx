"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Cog, PackagePlus, Printer, RefreshCw, Save, Scale, TrendingUp } from "lucide-react";
import { calculateMachineEnergy, calculateUnitProductCost, parseBRL } from "@/lib/clinic-finance-calculations";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type MachineCode = "horizontal_sunray" | "vertical_fiorini" | "shared";
type UnitMeasure = "ml" | "g" | "unidade";
type CatalogItem = {
  id: number;
  name: string;
  item_type: "service" | "product";
  machine_code: MachineCode;
  category_name: string;
  is_active: boolean;
  regulatory_status: "pending_review" | "approved" | "restricted";
  unit_cost: number | null;
  brand: string | null;
  supplier: string | null;
  purchase_price: number | null;
  package_quantity: number | null;
  unit_measure: UnitMeasure | null;
  last_price_update: string | null;
};
type PriceVersion = { id: number; catalog_id: number; amount: number; valid_from: string };
type Recipe = {
  id: number;
  catalog_id: number;
  duration_minutes: number;
  updated_at: string;
};
type MachineEnergy = {
  machine_code: Exclude<MachineCode, "shared">;
  power_watts: number;
  price_per_kwh: number;
  updated_at: string;
};
type MachineEnergyDraft = { power_watts: string; price_per_kwh: string };
type RecipeItem = { id: number; recipe_id: number; product_catalog_id: number; quantity: number };
type SaleSnapshot = {
  protocolName: string;
  machineCode: MachineCode;
  quantity: number;
  revenue: number;
  productCosts: number;
  energyCost: number;
  energySettingsConfigured?: boolean;
  machineEnergy?: { powerWatts: number; pricePerKwh: number; kwhPerHour: number; costPerHour: number } | null;
  contribution: number;
  contributionMarginPercent: number | null;
  contributionPerMinute: number | null;
  durationMinutes: number;
  totalDurationMinutes: number;
  products: Array<{ name: string; unitMeasure: UnitMeasure; quantityPerSession: number; unitCost: number; sessionCost: number; totalCost: number }>;
  priceVersionId: number | null;
  saleDate: string;
};
type SaleRow = {
  id: number;
  date: string;
  description: string;
  value: string | number;
  discount: string | number | null;
  juros: string | number | null;
  transaction_status: string | null;
  finance_catalog_id: number | null;
  machine_code: MachineCode | null;
  service_quantity: number | null;
  profitability_snapshot: SaleSnapshot | null;
};
type IngredientDraft = { product_catalog_id: number; quantity: string };
type ProductDraft = {
  name: string;
  brand: string;
  purchase_price: string;
  package_quantity: string;
  unit_measure: UnitMeasure;
};
type ProtocolDraft = {
  name: string;
  machine_code: Exclude<MachineCode, "shared">;
  price: string;
  duration_minutes: string;
};
type ProtocolTotals = {
  key: string;
  name: string;
  machine: MachineCode;
  revenue: number;
  contribution: number;
  quantity: number;
  duration: number;
  snapshotCount: number;
  legacyCount: number;
  productCosts: number;
  energyCost: number;
  margin: number | null;
  perSession: number | null;
  perMinute: number | null;
};

const today = () => new Date().toISOString().slice(0, 10);
const emptyProduct: ProductDraft = {
  name: "",
  brand: "",
  purchase_price: "",
  package_quantity: "",
  unit_measure: "ml",
};
const emptyProtocol = (): ProtocolDraft => ({
  name: "",
  machine_code: "horizontal_sunray",
  price: "",
  duration_minutes: "30",
});
const emptyMachineEnergy: MachineEnergyDraft = { power_watts: "", price_per_kwh: "" };
const machineLabel = (machine: MachineCode) => machine === "horizontal_sunray"
  ? "Deitada · Sunray"
  : machine === "vertical_fiorini" ? "Em pé · Fiorini" : "Compartilhado";
const money = (value: number | null | undefined) => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
}).format(value ?? 0);
const percent = (value: number | null) => value === null
  ? "—"
  : `${value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
const amount = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const normalized = trimmed.includes(",")
    ? trimmed.replace(/\./g, "").replace(",", ".")
    : trimmed;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : Number.NaN;
};
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Erro inesperado.";
const inputClass = "w-full rounded-xl border border-[#e4cfab] bg-white px-3 py-2 text-sm text-[#493426] outline-none focus:border-[#c99746]";
const cardClass = "rounded-2xl border border-[#ead5bb] bg-white p-4 shadow-[0_8px_24px_rgba(73,52,38,0.04)] sm:p-5";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl bg-[#493426] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#684934] disabled:cursor-not-allowed disabled:opacity-50";

export default function ProtocolProfitability() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const currentDate = new Date();
  const [activeTab, setActiveTab] = useState<"dashboard" | "products" | "protocols" | "machines">("dashboard");
  const [activeMachine, setActiveMachine] = useState<Exclude<MachineCode, "shared">>("horizontal_sunray");
  const [year, setYear] = useState(String(currentDate.getFullYear()));
  const [month, setMonth] = useState(String(currentDate.getMonth() + 1));
  const [protocolFilter, setProtocolFilter] = useState("all");
  const [machineFilter, setMachineFilter] = useState("all");
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [prices, setPrices] = useState<PriceVersion[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([]);
  const [sales, setSales] = useState<SaleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyProduct);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [protocolDraft, setProtocolDraft] = useState<ProtocolDraft>(() => emptyProtocol());
  const [ingredients, setIngredients] = useState<IngredientDraft[]>([]);
  const [machineEnergy, setMachineEnergy] = useState<MachineEnergy[]>([]);
  const [machineEnergyDrafts, setMachineEnergyDrafts] = useState<Record<Exclude<MachineCode, "shared">, MachineEnergyDraft>>({
    horizontal_sunray: { ...emptyMachineEnergy },
    vertical_fiorini: { ...emptyMachineEnergy },
  });
  const [machineEnergySaving, setMachineEnergySaving] = useState<Exclude<MachineCode, "shared"> | null>(null);

  const loadData = useCallback(async (active: () => boolean = () => true) => {
    setLoading(true);
    setError("");
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const [catalogResult, priceResult, recipeResult, itemResult, salesResult, machineEnergyResult] = await Promise.all([
      supabase.from("clinic_finance_catalog")
        .select("id, name, item_type, machine_code, category_name, is_active, regulatory_status, unit_cost, brand, supplier, purchase_price, package_quantity, unit_measure, last_price_update")
        .order("name"),
      supabase.from("clinic_finance_price_versions").select("id, catalog_id, amount, valid_from").order("valid_from"),
      supabase.from("clinic_protocol_recipes")
        .select("id, catalog_id, duration_minutes, updated_at"),
      supabase.from("clinic_protocol_recipe_items").select("id, recipe_id, product_catalog_id, quantity"),
      supabase.from("clinic_transactions")
        .select("id, date, description, value, discount, juros, transaction_status, finance_catalog_id, machine_code, service_quantity, profitability_snapshot")
        .eq("type", "Receita")
        .gte("date", start)
        .lte("date", end)
        .order("date"),
      supabase.from("clinic_machine_energy_settings")
        .select("machine_code, power_watts, price_per_kwh, updated_at"),
    ]);

    const failed = [catalogResult, priceResult, recipeResult, itemResult, salesResult, machineEnergyResult].find((result) => result.error);
    if (failed?.error) {
      if (active()) {
        const missingTable = ["42P01", "42703", "PGRST204", "PGRST205"].includes(failed.error.code ?? "");
        const migrationHint = failed === machineEnergyResult
          ? " Aplique a migration 202611140001_clinic_machine_energy_settings.sql pelo processo aprovado do Supabase."
          : " Aplique a migration 202611130002_protocol_profitability.sql pelo processo aprovado do Supabase.";
        setError(`Não foi possível carregar a rentabilidade: ${failed.error.message}.${missingTable ? migrationHint : ""}`);
        setLoading(false);
      }
      return;
    }

    if (!active()) return;
    setCatalog((catalogResult.data ?? []) as CatalogItem[]);
    setPrices((priceResult.data ?? []) as PriceVersion[]);
    setRecipes((recipeResult.data ?? []) as Recipe[]);
    setRecipeItems((itemResult.data ?? []) as RecipeItem[]);
    setSales((salesResult.data ?? []) as SaleRow[]);
    const energyRows = (machineEnergyResult.data ?? []) as MachineEnergy[];
    setMachineEnergy(energyRows);
    setMachineEnergyDrafts({
      horizontal_sunray: {
        power_watts: String(energyRows.find((entry) => entry.machine_code === "horizontal_sunray")?.power_watts ?? ""),
        price_per_kwh: String(energyRows.find((entry) => entry.machine_code === "horizontal_sunray")?.price_per_kwh ?? ""),
      },
      vertical_fiorini: {
        power_watts: String(energyRows.find((entry) => entry.machine_code === "vertical_fiorini")?.power_watts ?? ""),
        price_per_kwh: String(energyRows.find((entry) => entry.machine_code === "vertical_fiorini")?.price_per_kwh ?? ""),
      },
    });
    setLoading(false);
  }, [supabase, year]);

  useEffect(() => {
    let active = true;
    void loadData(() => active);
    return () => { active = false; };
  }, [loadData]);

  const products = useMemo(() => catalog.filter((item) => item.item_type === "product"), [catalog]);
  const services = useMemo(() => catalog.filter((item) => item.item_type === "service"), [catalog]);
  const productUnitCost = productDraft.package_quantity && productDraft.purchase_price
    ? (() => {
      try {
        return calculateUnitProductCost(amount(productDraft.purchase_price), amount(productDraft.package_quantity));
      } catch {
        return null;
      }
    })()
    : null;
  const energySettings = (["horizontal_sunray", "vertical_fiorini"] as const).map((machineCode) => {
    const watts = amount(machineEnergyDrafts[machineCode].power_watts);
    const tariff = amount(machineEnergyDrafts[machineCode].price_per_kwh);
    return {
      machineCode,
      watts,
      tariff,
      kwhPerHour: watts / 1000,
      costPerHour: watts / 1000 * tariff,
    };
  });

  const filteredSales = useMemo(() => sales.filter((sale) => {
    if (month !== "all" && Number(sale.date.slice(5, 7)) !== Number(month)) return false;
    if (protocolFilter !== "all" && String(sale.finance_catalog_id) !== protocolFilter) return false;
    if (machineFilter !== "all" && sale.machine_code !== machineFilter) return false;
    return sale.transaction_status !== "canceled" && sale.transaction_status !== "missed";
  }), [sales, month, protocolFilter, machineFilter]);

  const protocolTotals = useMemo<ProtocolTotals[]>(() => {
    const groups = new Map<string, ProtocolTotals>();
    for (const sale of filteredSales) {
      const item = services.find((entry) => entry.id === sale.finance_catalog_id);
      const snapshot = sale.profitability_snapshot;
      const machine = snapshot?.machineCode ?? sale.machine_code ?? item?.machine_code ?? "shared";
      const key = `${sale.finance_catalog_id ?? "legacy"}:${machine}`;
      const name = snapshot?.protocolName ?? item?.name ?? sale.description ?? "Protocolo não identificado";
      const group = groups.get(key) ?? {
        key, name, machine, revenue: 0, contribution: 0, quantity: 0,
        duration: 0, snapshotCount: 0, legacyCount: 0, productCosts: 0, energyCost: 0,
        margin: null, perSession: null, perMinute: null,
      };
      group.revenue += snapshot?.revenue ?? Math.max(0, parseBRL(sale.value) - parseBRL(sale.discount) + parseBRL(sale.juros));
      if (snapshot) {
        group.contribution += snapshot.contribution;
        group.quantity += snapshot.quantity;
        group.duration += snapshot.totalDurationMinutes;
        group.snapshotCount += 1;
        group.productCosts += snapshot.productCosts;
        group.energyCost += snapshot.energyCost ?? 0;
      } else {
        group.legacyCount += 1;
      }
      groups.set(key, group);
    }
    return [...groups.values()].map((group) => ({
      ...group,
      margin: group.snapshotCount && group.revenue > 0 ? group.contribution / group.revenue * 100 : null,
      perSession: group.snapshotCount && group.quantity > 0 ? group.contribution / group.quantity : null,
      perMinute: group.snapshotCount && group.duration > 0 ? group.contribution / group.duration : null,
    })).sort((a, b) => (b.perSession ?? -Infinity) - (a.perSession ?? -Infinity));
  }, [filteredSales, services]);

  const savedTotals = protocolTotals.filter((entry) => entry.snapshotCount > 0);
  const topBySession = [...savedTotals].sort((a, b) => (b.perSession ?? -Infinity) - (a.perSession ?? -Infinity))[0];
  const topByMargin = [...savedTotals].sort((a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity))[0];
  const topByMinute = [...savedTotals].sort((a, b) => (b.perMinute ?? -Infinity) - (a.perMinute ?? -Infinity))[0];
  const topByRevenue = [...protocolTotals].sort((a, b) => b.revenue - a.revenue)[0];
  const topByContribution = [...savedTotals].sort((a, b) => b.contribution - a.contribution)[0];
  const maxCost = Math.max(...protocolTotals.map((entry) => entry.productCosts + entry.energyCost), 1);
  const missingEnergyConfigCount = filteredSales.filter((sale) =>
    sale.profitability_snapshot && sale.profitability_snapshot.energySettingsConfigured === false,
  ).length;
  const maxContribution = Math.max(...protocolTotals.map((entry) => Math.abs(entry.contribution)), 1);
  const machineTotals = (["horizontal_sunray", "vertical_fiorini"] as const).map((machine) => {
    const entries = protocolTotals.filter((entry) => entry.machine === machine);
    return {
      machine,
      revenue: entries.reduce((sum, entry) => sum + entry.revenue, 0),
      contribution: entries.reduce((sum, entry) => sum + entry.contribution, 0),
      energyCost: entries.reduce((sum, entry) => sum + entry.energyCost, 0),
      sessions: entries.reduce((sum, entry) => sum + entry.quantity, 0),
    };
  });

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const purchasePrice = amount(productDraft.purchase_price);
    const packageQuantity = amount(productDraft.package_quantity);
    let unitCost: number;
    try {
      unitCost = calculateUnitProductCost(purchasePrice, packageQuantity);
    } catch (saveError) {
      setError(errorMessage(saveError));
      return;
    }
    if (!productDraft.name.trim()) {
      setError("Informe o nome do produto.");
      return;
    }
    setSaving(true);
    setError("");
    const payload = {
      name: productDraft.name.trim(),
      item_type: "product",
      machine_code: "shared",
      category_name: "Produtos",
      brand: productDraft.brand.trim() || null,
      supplier: null,
      purchase_price: purchasePrice,
      package_quantity: packageQuantity,
      unit_measure: productDraft.unit_measure,
      unit_cost: unitCost,
      last_price_update: today(),
    };
    const result = editingProductId
      ? await supabase.from("clinic_finance_catalog").update(payload).eq("id", editingProductId).select().single()
      : await supabase.from("clinic_finance_catalog").insert({
        ...payload,
        is_active: false,
        regulatory_status: "pending_review",
      }).select().single();
    if (result.error) {
      setError(`Não foi possível salvar o insumo: ${result.error.message}`);
      setSaving(false);
      return;
    }
    setProductDraft(emptyProduct);
    setEditingProductId(null);
    setNotice(`Insumo ${editingProductId ? "atualizado" : "cadastrado"} com custo unitário de ${money(unitCost)} por ${productDraft.unit_measure}.`);
    setSaving(false);
    await loadData();
  }

  async function saveMachineEnergy(event: React.FormEvent<HTMLFormElement>, machineCode: Exclude<MachineCode, "shared">) {
    event.preventDefault();
    const powerWatts = amount(machineEnergyDrafts[machineCode].power_watts);
    const pricePerKwh = amount(machineEnergyDrafts[machineCode].price_per_kwh);
    if (!Number.isFinite(powerWatts) || powerWatts <= 0 || !Number.isFinite(pricePerKwh)) {
      setError("Informe a potência da máquina em watts e uma tarifa válida por kWh.");
      return;
    }

    setMachineEnergySaving(machineCode);
    setError("");
    setNotice("");
    const { data, error: saveError } = await supabase
      .from("clinic_machine_energy_settings")
      .upsert({
        machine_code: machineCode,
        power_watts: powerWatts,
        price_per_kwh: pricePerKwh,
        updated_at: new Date().toISOString(),
      }, { onConflict: "machine_code" })
      .select("machine_code, power_watts, price_per_kwh, updated_at")
      .single();
    if (saveError || !data) {
      setError(`Não foi possível salvar a configuração de energia: ${saveError?.message ?? "registro não retornado"}`);
      setMachineEnergySaving(null);
      return;
    }

    setMachineEnergy((current) => [
      ...current.filter((entry) => entry.machine_code !== machineCode),
      data as MachineEnergy,
    ]);
    setNotice(`Consumo e tarifa de ${machineLabel(machineCode)} salvos.`);
    setMachineEnergySaving(null);
  }

  async function saveProtocol(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = protocolDraft.name.trim();
    const priceValue = amount(protocolDraft.price);
    const duration = Math.floor(amount(protocolDraft.duration_minutes));
    if (!name || !Number.isFinite(priceValue) || priceValue <= 0
      || !Number.isFinite(duration) || duration <= 0
      || ingredients.length < 1 || ingredients.length > 5
      || ingredients.some((entry) => !products.some((product) => product.id === entry.product_catalog_id)
        || !Number.isFinite(amount(entry.quantity)) || amount(entry.quantity) <= 0)) {
      setError("Informe nome, preço, duração e de 1 a 5 produtos com quantidades válidas.");
      return;
    }
    const duplicateProducts = new Set(ingredients.map((entry) => entry.product_catalog_id));
    if (duplicateProducts.size !== ingredients.length) {
      setError("Cada insumo pode aparecer uma única vez na composição.");
      return;
    }

    setSaving(true);
    setError("");
    let catalogId: number | undefined;
    if (!catalogId) {
      const { data: existing, error: existingError } = await supabase
        .from("clinic_finance_catalog")
        .select("id")
        .eq("name", name)
        .eq("machine_code", protocolDraft.machine_code)
        .eq("item_type", "service")
        .maybeSingle();
      if (existingError) {
        setError(`Não foi possível verificar o protocolo: ${existingError.message}`);
        setSaving(false);
        return;
      }
      if (existing) catalogId = existing.id;
      else {
        const { data, error: createError } = await supabase
          .from("clinic_finance_catalog")
          .insert({
            name,
            item_type: "service",
            machine_code: protocolDraft.machine_code,
            category_name: name,
            is_active: false,
            regulatory_status: "pending_review",
          })
          .select("id")
          .single();
        if (createError) {
          setError(`Não foi possível cadastrar o protocolo: ${createError.message}`);
          setSaving(false);
          return;
        }
        catalogId = data.id;
      }
    }
    const { error: priceError } = await supabase
      .from("clinic_finance_price_versions")
      .insert({ catalog_id: catalogId, amount: priceValue, valid_from: today() });
    if (priceError && !["23505", "409"].includes(priceError.code ?? "")) {
      setError(`O protocolo foi localizado, mas o preço não foi registrado: ${priceError.message}`);
      setSaving(false);
      return;
    }
    if (priceError) {
      const { data: sameDatePrice, error: sameDateError } = await supabase
        .from("clinic_finance_price_versions")
        .select("amount")
        .eq("catalog_id", catalogId)
        .eq("valid_from", today())
        .maybeSingle();
      if (sameDateError || Number(sameDatePrice?.amount) !== priceValue) {
        setError("Já existe um preço para esse protocolo nessa data. Escolha outra data de vigência.");
        setSaving(false);
        return;
      }
    }

    const recipePayload = {
      catalog_id: catalogId,
      duration_minutes: duration,
      energy_cost: 0,
      disposables_cost: 0,
      variable_labor_cost: 0,
      payment_fee_percent: 0,
      variable_tax_percent: 0,
      other_variable_cost: 0,
      updated_at: new Date().toISOString(),
    };
    const { data: savedRecipe, error: recipeError } = await supabase
      .from("clinic_protocol_recipes")
      .upsert(recipePayload, { onConflict: "catalog_id" })
      .select("id")
      .single();
    if (recipeError || !savedRecipe) {
      setError(`O preço foi registrado, mas a composição não foi salva: ${recipeError?.message ?? "registro não retornado"}`);
      setSaving(false);
      return;
    }

    const { data: oldItems, error: oldItemsError } = await supabase
      .from("clinic_protocol_recipe_items")
      .select("id, product_catalog_id")
      .eq("recipe_id", savedRecipe.id);
    if (oldItemsError) {
      setError(`O protocolo foi salvo, mas não foi possível atualizar os insumos: ${oldItemsError.message}`);
      setSaving(false);
      return;
    }
    const keepIds = new Set(ingredients.map((entry) => entry.product_catalog_id));
    const removeIds = (oldItems ?? []).filter((entry) => !keepIds.has(entry.product_catalog_id)).map((entry) => entry.id);
    if (removeIds.length) {
      const { error: removeError } = await supabase.from("clinic_protocol_recipe_items").delete().in("id", removeIds);
      if (removeError) {
        setError(`A composição principal foi salva, mas alguns insumos antigos permaneceram: ${removeError.message}`);
        setSaving(false);
        return;
      }
    }
    if (ingredients.length) {
      const { error: itemsError } = await supabase.from("clinic_protocol_recipe_items").upsert(
        ingredients.map((entry) => ({
          recipe_id: savedRecipe.id,
          product_catalog_id: entry.product_catalog_id,
          quantity: amount(entry.quantity),
        })),
        { onConflict: "recipe_id,product_catalog_id" },
      );
      if (itemsError) {
        setError(`A composição principal foi salva, mas alguns insumos não foram atualizados: ${itemsError.message}`);
        setSaving(false);
        return;
      }
    }

    setNotice(`Composição de ${name} salva. Preços e vendas anteriores foram preservados.`);
    setSaving(false);
    await loadData();
  }

  const statCards = [
    { title: "Maior contribuição por sessão", entry: topBySession, value: (entry: ProtocolTotals) => money(entry.perSession), sub: (entry: ProtocolTotals) => machineLabel(entry.machine) },
    { title: "Maior margem percentual", entry: topByMargin, value: (entry: ProtocolTotals) => percent(entry.margin), sub: (entry: ProtocolTotals) => entry.name },
    { title: "Maior contribuição por minuto", entry: topByMinute, value: (entry: ProtocolTotals) => `${money(entry.perMinute)} / min`, sub: (entry: ProtocolTotals) => entry.name },
    { title: "Maior faturamento", entry: topByRevenue, value: (entry: ProtocolTotals) => money(entry.revenue), sub: (entry: ProtocolTotals) => entry.name },
    { title: "Maior contribuição total", entry: topByContribution, value: (entry: ProtocolTotals) => money(entry.contribution), sub: (entry: ProtocolTotals) => entry.name },
  ];

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-5">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 12mm; }
          body * { visibility: hidden !important; }
          .profitability-report, .profitability-report * { visibility: visible !important; }
          .profitability-report { position: absolute !important; inset: 0 !important; width: 100% !important; padding: 0 !important; }
          .profitability-no-print { display: none !important; }
          .profitability-print-break { break-before: page; }
          .profitability-report section, .profitability-report article { break-inside: avoid; box-shadow: none !important; }
        }
      `}</style>

      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#ead5bb] bg-[linear-gradient(115deg,#fff9f0,#fff)] p-5 shadow-[0_12px_30px_rgba(73,52,38,0.05)] sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.23em] text-[#bd852f]">Finanças da clínica</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#493426] sm:text-3xl">Rentabilidade por protocolo</h2>
          <p className="mt-1 text-sm text-[#806b56]">A contribuição subtrai apenas os produtos da composição e não representa lucro líquido.</p>
        </div>
        <button type="button" onClick={() => window.print()} className={`${buttonClass} profitability-no-print bg-[#c99746] hover:bg-[#ad7931] ${activeTab !== "dashboard" ? "hidden" : ""}`}>
          <Printer className="size-4" /> Relatório A4 / PDF
        </button>
      </header>

      {error && <div role="alert" className="rounded-xl border border-[#f2d8d1] bg-[#fff5f2] p-4 text-sm text-[#a63d30]">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-[#d2e7d2] bg-[#f3faf1] p-4 text-sm text-[#258342]">{notice}</div>}

      <nav aria-label="Abas de rentabilidade" className="profitability-no-print flex flex-wrap gap-2 rounded-2xl border border-[#ead5bb] bg-white p-2">
        {([
          ["dashboard", "Painel de rentabilidade", TrendingUp],
          ["products", "Produtos", PackagePlus],
          ["protocols", "Cadastrar protocolos", Scale],
          ["machines", "Máquinas", Cog],
        ] as const).map(([tab, label, Icon]) => (
          <button
            key={tab}
            type="button"
            aria-current={activeTab === tab ? "page" : undefined}
            onClick={() => {
              setActiveTab(tab);
              setError("");
              setNotice("");
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === tab
                ? "bg-[#493426] text-white shadow-sm"
                : "text-[#765f48] hover:bg-[#fff7e9]"
            }`}
          >
            <Icon className="size-4" />{label}
          </button>
        ))}
      </nav>

      <div className={`profitability-no-print flex flex-wrap items-end gap-3 rounded-2xl border border-[#ead5bb] bg-white p-4 ${activeTab !== "dashboard" ? "hidden" : ""}`}>
        <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Ano
          <select value={year} onChange={(event) => setYear(event.target.value)} className={`${inputClass} min-w-28`}>
            {Array.from(new Set([String(currentDate.getFullYear()), ...sales.map((sale) => sale.date.slice(0, 4))])).sort((a, b) => b.localeCompare(a)).map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Mês
          <select value={month} onChange={(event) => setMonth(event.target.value)} className={`${inputClass} min-w-36`}>
            <option value="all">Ano inteiro</option>
            {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={String(index + 1)}>{new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(2026, index, 1))}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Protocolo
          <select value={protocolFilter} onChange={(event) => setProtocolFilter(event.target.value)} className={`${inputClass} min-w-48`}>
            <option value="all">Todos</option>
            {services.map((service) => <option key={service.id} value={service.id}>{service.name} · {machineLabel(service.machine_code)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Máquina
          <select value={machineFilter} onChange={(event) => setMachineFilter(event.target.value)} className={`${inputClass} min-w-40`}>
            <option value="all">Todas</option>
            <option value="horizontal_sunray">Deitada · Sunray</option>
            <option value="vertical_fiorini">Em pé · Fiorini</option>
          </select>
        </label>
        <button type="button" onClick={() => void loadData()} className={`${buttonClass} profitability-no-print`}><RefreshCw className="size-4" /> Atualizar</button>
        <p className="ml-auto text-xs text-[#8b7864]">{month === "all" ? `Ano ${year}` : `${new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(Number(year), Number(month) - 1, 1))} de ${year}`}</p>
      </div>

      <div className={`profitability-report flex flex-col gap-5 ${activeTab !== "dashboard" ? "hidden" : ""}`}>
        <div className="hidden print:block">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#bd852f]">Bronze UP · Relatório gerencial</p>
          <h1 className="mt-1 text-2xl font-bold text-[#493426]">Rentabilidade por protocolo</h1>
          <p className="text-sm text-[#806b56]">{month === "all" ? `Ano ${year}` : `${new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(Number(year), Number(month) - 1, 1))} de ${year}`} · valores em reais</p>
        </div>

        {loading ? <div className={cardClass}>Carregando dados de rentabilidade...</div> : (
          <>
            <section aria-label="Indicadores de rentabilidade" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
              {statCards.map(({ title, entry, value, sub }) => (
                <article key={title} className={`${cardClass} min-w-0 bg-[#fffdf9]`}>
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#806b56]">{title}</p>
                  <p className="mt-3 truncate text-xl font-bold text-[#493426]" title={entry ? value(entry) : undefined}>{entry ? value(entry) : "Não calculado"}</p>
                  <p className="mt-2 truncate text-xs text-[#8b7864]">{entry ? sub(entry) : "Faltam vendas com composição salva"}</p>
                </article>
              ))}
            </section>

            {protocolTotals.some((entry) => entry.legacyCount > 0) && (
              <p role="status" className="rounded-xl border border-[#ead5bb] bg-[#fff7e9] p-3 text-xs leading-5 text-[#76592e]">
                Há vendas antigas sem snapshot de composição. Elas aparecem no faturamento, mas não são usadas para calcular contribuição. Vendas registradas após ativar este módulo armazenam os custos da data da venda.
              </p>
            )}
            {missingEnergyConfigCount > 0 && (
              <p role="status" className="rounded-xl border border-[#ead5bb] bg-[#fff7e9] p-3 text-xs leading-5 text-[#76592e]">
                {missingEnergyConfigCount} atendimento(s) com composição foram registrados sem configuração de energia da máquina. Configure potência e tarifa na aba Máquinas; os novos valores não alteram snapshots anteriores.
              </p>
            )}

            <div className="grid gap-4 xl:grid-cols-2">
              <section className={cardClass}>
                <h3 className="font-bold text-[#493426]">Custos de produtos e energia por protocolo</h3>
                <p className="mt-1 text-xs text-[#8b7864]">Os custos de energia são calculados pela potência e duração do protocolo; snapshots preservam os valores da venda.</p>
                <div className="mt-4 space-y-3">
                  {protocolTotals.filter((entry) => entry.snapshotCount > 0).sort((a, b) => (b.productCosts + b.energyCost) - (a.productCosts + a.energyCost)).map((entry) => (
                    <div key={entry.key}>
                      <div className="flex justify-between gap-3 text-xs"><span className="truncate font-semibold text-[#493426]">{entry.name} · {machineLabel(entry.machine)}</span><strong>{money(entry.productCosts + entry.energyCost)}</strong></div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className="h-full rounded-full bg-[#bd5b4b]" style={{ width: `${(entry.productCosts + entry.energyCost) / maxCost * 100}%` }} /></div>
                      <p className="mt-1 text-[10px] text-[#927d67]">Produtos {money(entry.productCosts)} · Energia {money(entry.energyCost)}</p>
                    </div>
                  ))}
                  {!savedTotals.length && <p className="py-6 text-center text-sm text-[#927d67]">Sem vendas com composição no período.</p>}
                </div>
              </section>
              <section className={cardClass}>
                <h3 className="font-bold text-[#493426]">Margem de contribuição total</h3>
                <p className="mt-1 text-xs text-[#8b7864]">Contribuição após custos variáveis; não representa lucro líquido.</p>
                <div className="mt-4 space-y-3">
                  {[...savedTotals].sort((a, b) => b.contribution - a.contribution).map((entry) => (
                    <div key={entry.key}>
                      <div className="flex justify-between gap-3 text-xs"><span className="truncate font-semibold text-[#493426]">{entry.name} · {machineLabel(entry.machine)}</span><strong className={entry.contribution < 0 ? "text-[#bd5b4b]" : "text-[#258342]"}>{money(entry.contribution)}</strong></div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#f1e8dc]"><div className={`h-full rounded-full ${entry.contribution < 0 ? "bg-[#bd5b4b]" : "bg-[#40a264]"}`} style={{ width: `${Math.abs(entry.contribution) / maxContribution * 100}%` }} /></div>
                      <p className="mt-1 text-[10px] text-[#927d67]">Margem {percent(entry.margin)} · {money(entry.perSession)} por sessão · {money(entry.perMinute)} por minuto</p>
                    </div>
                  ))}
                  {!savedTotals.length && <p className="py-6 text-center text-sm text-[#927d67]">Sem vendas com composição no período.</p>}
                </div>
              </section>
            </div>

            <section className={cardClass}>
              <h3 className="font-bold text-[#493426]">Comparação entre máquinas</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {machineTotals.map((entry) => (
                  <article key={entry.machine} className="rounded-xl bg-[#fff9f0] p-4">
                    <h4 className="font-semibold text-[#493426]">{machineLabel(entry.machine)}</h4>
                    <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                      <div><dt className="text-[#8b7864]">Faturamento</dt><dd className="font-bold">{money(entry.revenue)}</dd></div>
                      <div><dt className="text-[#8b7864]">Contribuição</dt><dd className="font-bold">{money(entry.contribution)}</dd></div>
                      <div><dt className="text-[#8b7864]">Custo de energia</dt><dd className="font-bold">{money(entry.energyCost)}</dd></div>
                      <div><dt className="text-[#8b7864]">Sessões</dt><dd className="font-bold">{entry.sessions}</dd></div>
                      <div><dt className="text-[#8b7864]">Por sessão</dt><dd className="font-bold">{entry.sessions ? money(entry.contribution / entry.sessions) : "—"}</dd></div>
                    </dl>
                  </article>
                ))}
              </div>
            </section>

            <section className={cardClass}>
              <h3 className="font-bold text-[#493426]">Ranking e comparação de protocolos</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                  <thead><tr className="border-b border-[#ead5bb] text-[#806b56]">
                    <th className="p-2">Protocolo / máquina</th><th className="p-2">Faturamento</th><th className="p-2">Sessões</th><th className="p-2">Custo dos produtos</th><th className="p-2">Energia</th><th className="p-2">Contribuição</th><th className="p-2">Margem</th><th className="p-2">Por minuto</th>
                  </tr></thead>
                  <tbody>{protocolTotals.map((entry) => (
                    <tr key={entry.key} className="border-b border-[#f1e8dc]">
                      <td className="p-2 font-semibold">{entry.name}<span className="block font-normal text-[#8b7864]">{machineLabel(entry.machine)}</span></td>
                      <td className="p-2">{money(entry.revenue)}</td><td className="p-2">{entry.quantity || "—"}</td><td className="p-2">{entry.snapshotCount ? money(entry.productCosts) : "Sem snapshot"}</td><td className="p-2">{entry.snapshotCount ? money(entry.energyCost) : "—"}</td>
                      <td className="p-2 font-bold">{entry.snapshotCount ? money(entry.contribution) : "—"}</td><td className="p-2">{percent(entry.margin)}</td><td className="p-2">{money(entry.perMinute)}</td>
                    </tr>
                  ))}</tbody>
                  {!protocolTotals.length && <tbody><tr><td colSpan={8} className="p-5 text-center text-[#927d67]">Não há vendas neste filtro.</td></tr></tbody>}
                </table>
              </div>
            </section>
          </>
        )}
      </div>

        <div className={`profitability-no-print grid gap-5 ${activeTab === "products" || activeTab === "protocols" ? "" : "hidden"}`}>
          {activeTab === "products" && <section className={cardClass}>
            <div className="flex items-center gap-2"><PackagePlus className="size-5 text-[#bd852f]" /><h3 className="font-bold text-[#493426]">Produtos e insumos</h3></div>
            <form onSubmit={(event) => void saveProduct(event)} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Nome do produto<input required maxLength={120} value={productDraft.name} onChange={(event) => setProductDraft((draft) => ({ ...draft, name: event.target.value }))} className={inputClass} /></label>
              <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Marca<input value={productDraft.brand} onChange={(event) => setProductDraft((draft) => ({ ...draft, brand: event.target.value }))} className={inputClass} /></label>
              <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Preço de compra (R$)<input required type="number" min="0" step="0.01" value={productDraft.purchase_price} onChange={(event) => setProductDraft((draft) => ({ ...draft, purchase_price: event.target.value }))} className={inputClass} /></label>
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Quantidade útil<input required type="number" min="0.001" step="0.001" value={productDraft.package_quantity} onChange={(event) => setProductDraft((draft) => ({ ...draft, package_quantity: event.target.value }))} className={inputClass} /></label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Unidade<select value={productDraft.unit_measure} onChange={(event) => setProductDraft((draft) => ({ ...draft, unit_measure: event.target.value as UnitMeasure }))} className={inputClass}><option value="ml">ml</option><option value="g">g</option><option value="unidade">unidade</option></select></label>
              </div>
              <div className="flex items-center rounded-xl bg-[#fff9f0] px-3 text-sm text-[#765f48] sm:col-span-2">
                Custo unitário: <strong className="ml-2 text-[#493426]">{productUnitCost === null ? "Informe preço e quantidade" : `${money(productUnitCost)} / ${productDraft.unit_measure}`}</strong>
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <button disabled={saving} className={buttonClass}><Save className="size-4" />{saving ? "Salvando..." : editingProductId ? "Atualizar insumo" : "Cadastrar insumo"}</button>
                {editingProductId && <button type="button" onClick={() => { setEditingProductId(null); setProductDraft(emptyProduct); }} className="rounded-xl border border-[#ead5bb] px-4 py-2 text-sm">Cancelar edição</button>}
              </div>
            </form>
            <div className="mt-5 space-y-2">
              {products.map((product) => (
                <article key={product.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f1e8dc] p-3 text-xs">
                  <div><strong className="text-sm text-[#493426]">{product.name}</strong><p className="mt-1 text-[#8b7864]">{product.brand || "Marca não informada"} · atualizado {product.last_price_update ?? "sem data"}</p></div>
                  <div className="text-right"><strong>{product.unit_cost === null ? "Sem custo unitário" : `${money(product.unit_cost)} / ${product.unit_measure}`}</strong><p className="text-[#8b7864]">{money(product.purchase_price)} / {product.package_quantity ?? "—"} {product.unit_measure}</p><button type="button" onClick={() => { setEditingProductId(product.id); setProductDraft({ name: product.name, brand: product.brand ?? "", purchase_price: String(product.purchase_price ?? ""), package_quantity: String(product.package_quantity ?? ""), unit_measure: product.unit_measure ?? "ml" }); }} className="mt-1 text-[#9b6a23] underline">Editar</button></div>
                </article>
              ))}
              {!products.length && <p className="text-xs text-[#927d67]">Nenhum insumo cadastrado.</p>}
            </div>
          </section>}

          {activeTab === "protocols" && <section className={cardClass}>
            <div className="flex items-center gap-2"><Scale className="size-5 text-[#bd852f]" /><h3 className="font-bold text-[#493426]">Composição do protocolo por máquina</h3></div>
            <form onSubmit={(event) => void saveProtocol(event)} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Nome do protocolo<input required value={protocolDraft.name} onChange={(event) => setProtocolDraft((draft) => ({ ...draft, name: event.target.value }))} className={inputClass} /></label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Máquina<select value={protocolDraft.machine_code} onChange={(event) => setProtocolDraft((draft) => ({ ...draft, machine_code: event.target.value as ProtocolDraft["machine_code"] }))} className={inputClass}><option value="horizontal_sunray">Deitada · Sunray</option><option value="vertical_fiorini">Em pé · Fiorini</option></select></label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Preço de venda por sessão (R$)<input required type="number" min="0.01" step="0.01" value={protocolDraft.price} onChange={(event) => setProtocolDraft((draft) => ({ ...draft, price: event.target.value }))} className={inputClass} /></label>
                <label className="grid gap-1 text-xs font-semibold text-[#806b56]">Duração da sessão (minutos)<input required type="number" min="1" step="1" value={protocolDraft.duration_minutes} onChange={(event) => setProtocolDraft((draft) => ({ ...draft, duration_minutes: event.target.value }))} className={inputClass} /></label>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#806b56]">Produtos usados por sessão</h4>
                  <p className="mt-1 text-[11px] text-[#8b7864]">Cadastre de 1 a 5 produtos e a quantidade consumida de cada um.</p>
                </div>
                <button
                  type="button"
                  disabled={ingredients.length >= 5 || (products.length > 0 && ingredients.length >= products.length)}
                  onClick={() => {
                    if (!products.length) {
                      setActiveTab("products");
                      return;
                    }
                    const unusedProduct = products.find((product) => !ingredients.some((entry) => entry.product_catalog_id === product.id));
                    if (unusedProduct) setIngredients((current) => [...current, { product_catalog_id: unusedProduct.id, quantity: "1" }]);
                  }}
                  className="shrink-0 rounded-lg border border-[#ead5bb] px-3 py-1.5 text-xs font-semibold text-[#76592e] disabled:opacity-40"
                >
                  {products.length ? `+ Adicionar produto (${ingredients.length}/5)` : "Cadastrar produtos"}
                </button>
              </div>
              {ingredients.map((ingredient, index) => {
                const product = products.find((entry) => entry.id === ingredient.product_catalog_id);
                return <div key={`${ingredient.product_catalog_id}-${index}`} className="grid grid-cols-[1fr_100px_auto] items-end gap-2">
                  <label className="grid gap-1 text-xs text-[#806b56]">Produto {index + 1}<select value={ingredient.product_catalog_id} onChange={(event) => setIngredients((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, product_catalog_id: Number(event.target.value) } : entry))} className={inputClass}>{products.map((entry) => <option key={entry.id} value={entry.id} disabled={ingredients.some((selected, selectedIndex) => selectedIndex !== index && selected.product_catalog_id === entry.id)}>{entry.name} · {entry.unit_cost === null ? "sem custo" : `${money(entry.unit_cost)}/${entry.unit_measure}`}</option>)}</select></label>
                  <label className="grid gap-1 text-xs text-[#806b56]">Uso ({product?.unit_measure ?? "un"})<input type="number" min="0.001" step="0.001" value={ingredient.quantity} onChange={(event) => setIngredients((current) => current.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: event.target.value } : entry))} className={inputClass} /></label>
                  <button type="button" onClick={() => setIngredients((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label="Remover insumo" className="mb-1 rounded-lg px-2 py-2 text-sm text-[#a14b3d] hover:bg-[#fff5f3]">Remover</button>
                </div>;
              })}
              {!products.length && <p className="rounded-lg bg-[#fff7e9] p-3 text-xs text-[#76592e]">Cadastre primeiro os produtos na aba Produtos para montar a composição do protocolo.</p>}
              {products.length > 0 && !ingredients.length && <p className="rounded-lg bg-[#fff7e9] p-3 text-xs text-[#76592e]">Adicione pelo menos 1 produto. Cada protocolo pode usar até 5 produtos diferentes.</p>}
              <p className="rounded-lg bg-[#fff9f0] p-2 text-xs text-[#76592e]">Custo de produtos por sessão: <strong>{money(ingredients.reduce((sum, ingredient) => sum + (products.find((item) => item.id === ingredient.product_catalog_id)?.unit_cost ?? 0) * amount(ingredient.quantity), 0))}</strong></p>
              <button disabled={saving} className={buttonClass}><Save className="size-4" />{saving ? "Salvando..." : "Salvar protocolo e composição"}</button>
              <p className="text-[11px] leading-5 text-[#8b7864]">O custo de produtos desta composição é calculado separadamente da energia, que usa a configuração da máquina e a duração da sessão. Preço é versionado por data; alterações afetam novas vendas, não os snapshots existentes. Serviços inativos ou pendentes continuam sujeitos ao fluxo de aprovação atual.</p>
            </form>
          </section>}
        </div>

        {activeTab === "machines" && (
          <section className="profitability-no-print rounded-2xl border border-[#ead5bb] bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><Cog className="size-5 text-[#bd852f]" /><h3 className="font-bold text-[#493426]">Máquinas de bronzeamento</h3></div>
                <p className="mt-1 text-sm text-[#8b7864]">Configure o consumo e a tarifa de energia de cada máquina. O custo por sessão considera a duração cadastrada no protocolo.</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Máquinas">
              {([
                { code: "horizontal_sunray", label: "Deitada · Sunray" },
                { code: "vertical_fiorini", label: "Em pé · Fiorini" },
              ] as const).map((machine) => (
                <button
                  key={machine.code}
                  type="button"
                  role="tab"
                  aria-selected={activeMachine === machine.code}
                  onClick={() => setActiveMachine(machine.code)}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold ${activeMachine === machine.code ? "bg-[#493426] text-white" : "border border-[#ead5bb] bg-white text-[#684934]"}`}
                >
                  {machine.label}
                </button>
              ))}
            </div>
            {(() => {
              const machine = activeMachine;
              const machineServices = services.filter((service) => service.machine_code === machine);
              const energy = energySettings.find((entry) => entry.machineCode === machine)!;
              const savedEnergy = machineEnergy.find((entry) => entry.machine_code === machine);
              return <article className="mt-4 grid gap-5 rounded-2xl border border-[#f1e8dc] bg-[#fffdf9] p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div>
                  <h4 className="font-semibold text-[#493426]">{machineLabel(machine)}</h4>
                  <form onSubmit={(event) => void saveMachineEnergy(event, machine)} className="mt-3 space-y-3">
                    <label className="grid gap-1 text-xs text-[#806b56]">
                      Potência da máquina (W)
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={machineEnergyDrafts[machine].power_watts}
                        onChange={(event) => setMachineEnergyDrafts((current) => ({ ...current, [machine]: { ...current[machine], power_watts: event.target.value } }))}
                        className={inputClass}
                        placeholder="Ex.: 3000"
                      />
                    </label>
                    <label className="grid gap-1 text-xs text-[#806b56]">
                      Tarifa de energia (R$/kWh)
                      <input
                        type="number"
                        min="0"
                        step="0.000001"
                        required
                        value={machineEnergyDrafts[machine].price_per_kwh}
                        onChange={(event) => setMachineEnergyDrafts((current) => ({ ...current, [machine]: { ...current[machine], price_per_kwh: event.target.value } }))}
                        className={inputClass}
                        placeholder="Ex.: 0.95"
                      />
                    </label>
                    <div className="grid gap-2 rounded-xl bg-[#fff9f0] p-3 text-sm sm:grid-cols-2">
                      <p className="text-[#76592e]">Consumo por hora <strong className="block text-base text-[#493426]">{energy.watts > 0 ? `${energy.kwhPerHour.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} kWh` : "Informe a potência"}</strong></p>
                      <p className="text-[#76592e]">Custo por hora <strong className="block text-base text-[#493426]">{energy.watts > 0 && Number.isFinite(energy.tariff) ? money(energy.costPerHour) : "Informe potência e tarifa"}</strong></p>
                    </div>
                    <button disabled={machineEnergySaving !== null} className={buttonClass}>
                      <Save className="size-4" />{machineEnergySaving === machine ? "Salvando..." : "Salvar energia da máquina"}
                    </button>
                    {savedEnergy && <p className="text-[11px] text-[#8b7864]">Configuração salva em {new Date(savedEnergy.updated_at).toLocaleDateString("pt-BR")}.</p>}
                  </form>
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-[#493426]">Protocolos desta máquina</h4>
                    <button
                      type="button"
                      onClick={() => {
                        setProtocolDraft({ ...emptyProtocol(), machine_code: machine });
                        setIngredients([]);
                        setActiveTab("protocols");
                        setError("");
                        setNotice("");
                      }}
                      className={buttonClass}
                    >
                      <Scale className="size-4" /> Cadastrar protocolo
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {machineServices.map((service) => {
                      const price = prices
                        .filter((entry) => entry.catalog_id === service.id && entry.valid_from <= today())
                        .sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0];
                      const recipe = recipes.find((entry) => entry.catalog_id === service.id);
                      const ingredientCount = recipe
                        ? recipeItems.filter((entry) => entry.recipe_id === recipe.id).length
                        : 0;
                      const sessionEnergy = energy.watts > 0 && Number.isFinite(energy.tariff) && recipe
                        ? calculateMachineEnergy(energy.watts, energy.tariff, recipe.duration_minutes).sessionCost
                        : null;
                      return <div key={service.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm">
                        <span className="font-medium text-[#493426]">{service.name}</span>
                        <span className="text-xs text-[#8b7864]">
                          {price ? money(price.amount) : "Sem preço"} · {ingredientCount ? `${ingredientCount} ${ingredientCount === 1 ? "produto" : "produtos"}` : "Sem composição"}
                          {sessionEnergy !== null ? ` · Energia/sessão: ${money(sessionEnergy)}` : ""}
                        </span>
                      </div>;
                    })}
                    {!machineServices.length && <p className="rounded-xl bg-white px-3 py-3 text-sm text-[#8b7864]">Nenhum protocolo cadastrado para esta máquina.</p>}
                  </div>
                </div>
              </article>;
            })()}
          </section>
        )}
      {!loading && !error && !catalog.length && activeTab === "dashboard" && <div className={cardClass}>Catálogo sem serviços ou produtos. Cadastre os produtos e protocolos nas abas correspondentes para começar; nenhum valor fictício foi incluído.</div>}
    </div>
  );
}
