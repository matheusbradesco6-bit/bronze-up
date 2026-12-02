"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { AlertTriangle, Bell, Box, ChevronDown, Clock3, Coins, ImagePlus, Maximize2, Minus, Package, PieChart, Plus, Search } from "lucide-react";
import { parsePrice } from "./portal-price";

type MovementKind = "cadastro" | "saida";
type Product = {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unitPriceCents: number;
  hasPhoto: boolean;
  lastKind: MovementKind;
  lastAt: string;
};
type Movement = { id: string; productName: string; kind: MovementKind; quantity: number; createdAt: string };
type StockData = { products: Product[]; movements: Movement[]; categories: string[] };

const columns = ["Produto", "Categoria", "Quantidade", "Custo Unit.", "Status", "Última Movimentação"];
const panelClass = "rounded-xl border border-[#ead8ca] bg-[#fbf6f1] p-4 shadow-[0_3px_8px_rgba(87,48,25,0.07)]";
const fieldClass = "w-full rounded-lg border border-[#dfd0c6] bg-white px-3 py-2 text-sm text-[#513121] focus:outline focus:outline-2 focus:outline-[#a7612a]";
const buttonClass = "rounded-lg bg-[#a7612a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#87491e] disabled:cursor-not-allowed disabled:opacity-50";

function money(cents: bigint) {
  return `R$ ${(cents / BigInt(100)).toLocaleString("pt-BR")},${String(cents % BigInt(100)).padStart(2, "0")}`;
}

function movementDate(date: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(date));
}

function searchKey(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

function validStockData(value: unknown): value is StockData {
  if (typeof value !== "object" || value === null || !("products" in value) || !Array.isArray(value.products)
    || !("movements" in value) || !Array.isArray(value.movements)
    || !("categories" in value) || !Array.isArray(value.categories)
    || !value.categories.every((category: unknown) => typeof category === "string" && category.trim().length > 0)) return false;
  const validDate = (date: unknown) => typeof date === "string" && !Number.isNaN(Date.parse(date));
  const validKind = (kind: unknown) => kind === "cadastro" || kind === "saida";
  return value.products.every((product: unknown) => typeof product === "object" && product !== null
    && "id" in product && typeof product.id === "string" && "name" in product && typeof product.name === "string"
    && "category" in product && typeof product.category === "string"
    && "quantity" in product && typeof product.quantity === "number" && Number.isSafeInteger(product.quantity) && product.quantity >= 0
    && "unitPriceCents" in product && typeof product.unitPriceCents === "number" && Number.isSafeInteger(product.unitPriceCents) && product.unitPriceCents >= 0
    && "hasPhoto" in product && typeof product.hasPhoto === "boolean"
    && "lastKind" in product && validKind(product.lastKind) && "lastAt" in product && validDate(product.lastAt))
    && value.movements.every((movement: unknown) => typeof movement === "object" && movement !== null
      && "id" in movement && typeof movement.id === "string" && "productName" in movement && typeof movement.productName === "string"
      && "kind" in movement && validKind(movement.kind) && "quantity" in movement && typeof movement.quantity === "number"
      && Number.isSafeInteger(movement.quantity) && movement.quantity >= 0 && "createdAt" in movement && validDate(movement.createdAt));
}

function PhotoDialog({ name, src, onClose }: { name: string; src: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return <dialog ref={dialogRef} onClose={onClose} aria-labelledby="stock-photo-title" className="m-auto max-h-[90vh] w-[min(90vw,640px)] rounded-xl bg-[#fbf6f1] p-4 text-[#513121] shadow-2xl backdrop:bg-black/60">
    <div className="flex items-center justify-between gap-3">
      <h2 id="stock-photo-title" className="font-serif text-lg font-bold">Foto de {name}</h2>
      <button type="button" onClick={() => dialogRef.current?.close()} className="rounded-lg border border-[#dfd0c6] px-3 py-2 text-sm font-semibold">Fechar</button>
    </div>
    <Image src={src} alt={`Foto ampliada de ${name}`} width={800} height={800} unoptimized className="mt-4 max-h-[70vh] w-full rounded-lg object-contain" />
  </dialog>;
}

export default function StockPreview({ demoMode = false }: { demoMode?: boolean }) {
  const [data, setData] = useState<StockData>({ products: [], movements: [], categories: [] });
  const [demoPhotos, setDemoPhotos] = useState<Record<string, string>>({});
  const [expandedPhoto, setExpandedPhoto] = useState<{ name: string; src: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [categoryFormOpen, setCategoryFormOpen] = useState(false);
  const [productCategoryFormOpen, setProductCategoryFormOpen] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [categoryError, setCategoryError] = useState("");
  const [formOpen, setFormOpen] = useState(demoMode);
  const [withdrawalOpen, setWithdrawalOpen] = useState(false);
  const [withdrawalQuery, setWithdrawalQuery] = useState("");
  const [withdrawalCategory, setWithdrawalCategory] = useState("");
  const [withdrawalId, setWithdrawalId] = useState("");
  const [withdrawalQuantity, setWithdrawalQuantity] = useState("1");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoReading, setPhotoReading] = useState(false);
  const loadId = useRef(0);
  const busyRef = useRef(false);
  const photoReadId = useRef(0);
  const categoryMenuRef = useRef<HTMLDetailsElement>(null);

  function choosePhoto(file: File) {
    const id = ++photoReadId.current;
    setPhoto(null);
    setActionError("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size === 0 || file.size > 1024 * 1024) {
      setPhotoReading(false);
      setActionError("Escolha uma foto PNG, JPEG ou WebP de até 1 MB.");
      return;
    }
    setPhotoReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      if (id !== photoReadId.current) return;
      setPhotoReading(false);
      if (typeof reader.result !== "string") {
        setActionError("Não foi possível ler a foto. Tente novamente.");
        return;
      }
      setPhoto(reader.result);
    };
    reader.onerror = () => {
      if (id !== photoReadId.current) return;
      setPhotoReading(false);
      setActionError("Não foi possível ler a foto. Tente novamente.");
    };
    reader.readAsDataURL(file);
  }

  const load = useCallback(async (signal?: AbortSignal) => {
    if (demoMode) {
      setLoadError("");
      setLoading(false);
      return;
    }
    const id = ++loadId.current;
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch("/api/portal-estoque", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível carregar o estoque.");
      if (!validStockData(result)) throw new Error("Resposta inválida ao carregar o estoque.");
      if (id === loadId.current && !signal?.aborted) setData(result);
    } catch (error) {
      if (id === loadId.current && !signal?.aborted) {
        console.error("Falha ao carregar estoque:", error);
        setLoadError(error instanceof Error ? error.message : "Não foi possível carregar o estoque.");
      }
    } finally {
      if (id === loadId.current && !signal?.aborted) setLoading(false);
    }
  }, [demoMode]);

  useEffect(() => {
    const controller = new AbortController();
    const currentLoadId = loadId;
    void load(controller.signal);
    return () => { controller.abort(); ++currentLoadId.current; };
  }, [load]);

  useEffect(() => {
    function closeCategoryMenu(event: MouseEvent) {
      const menu = categoryMenuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }
    document.addEventListener("click", closeCategoryMenu, true);
    return () => document.removeEventListener("click", closeCategoryMenu, true);
  }, []);

  async function createCategory(value: string, selectForProduct = false) {
    if (busyRef.current) return;
    const categoryName = value.trim();
    if (!categoryName || categoryName.length > 80) {
      setCategoryError("Informe um nome de categoria válido.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setCategoryError("");
    setNotice("");
    try {
      if (demoMode) {
        if (data.categories.some((existing) => existing.toLocaleLowerCase("pt-BR") === categoryName.toLocaleLowerCase("pt-BR"))) {
          setCategoryError("Esta categoria já existe.");
          return;
        }
        setData((current) => ({ ...current, categories: [...current.categories, categoryName].sort((a, b) => a.localeCompare(b, "pt-BR")) }));
      } else {
        const response = await fetch("/api/portal-estoque/categorias", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: categoryName }),
        });
        const result = await response.json();
        if (!response.ok) {
          setCategoryError(result.error || "Não foi possível criar a categoria.");
          if (response.status === 409) await load();
          return;
        }
        if (typeof result.name !== "string" || result.name !== categoryName) throw new Error("Resposta inválida ao criar categoria.");
      }
      if (selectForProduct) setCategory(categoryName);
      setNewCategory("");
      setCategoryFormOpen(false);
      setProductCategoryFormOpen(false);
      setNotice("Categoria criada.");
      await load();
    } catch (error) {
      console.error("Falha na comunicação ao criar categoria:", error);
      setLoadError("Não foi possível confirmar a criação da categoria. Atualize o estoque antes de tentar novamente.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current || photoReading) return;
    const priceCents = parsePrice(price);
    const count = Number(quantity);
    if (!name.trim() || !category.trim() || !quantity.trim() || !Number.isSafeInteger(count) || count < 0 || count > 1000000
      || priceCents === null || !Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 99999999) {
      setActionError("Informe nome, categoria, quantidade inteira e preço unitário válidos.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      if (demoMode) {
        const now = new Date().toISOString();
        const productId = `demo-product-${Date.now()}`;
        if (photo) setDemoPhotos((current) => ({ ...current, [productId]: photo }));
        setData((current) => ({
          ...current,
          categories: current.categories.some((item) => item.toLocaleLowerCase("pt-BR") === category.trim().toLocaleLowerCase("pt-BR")) ? current.categories : [...current.categories, category.trim()],
          products: [{ id: productId, name: name.trim(), category: category.trim(), quantity: count, unitPriceCents: priceCents, hasPhoto: Boolean(photo), lastKind: "cadastro", lastAt: now }, ...current.products],
          movements: [{ id: `demo-movement-${productId}`, productName: name.trim(), kind: "cadastro", quantity: count, createdAt: now }, ...current.movements],
        }));
        setName(""); setCategory(""); setQuantity(""); setPrice(""); setPhoto(null);
        setFormOpen(false);
        setNotice("Produto adicionado somente à prévia local.");
        await load();
        return;
      }
      const response = await fetch("/api/portal-estoque", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), category: category.trim(), quantity: count, unitPriceCents: priceCents, photo }),
      });
      const result = await response.json();
      if (!response.ok) { setActionError(result.error || "Não foi possível cadastrar o produto."); return; }
      if (typeof result.id !== "string") throw new Error("Resposta inválida ao cadastrar o produto.");
      setName(""); setCategory(""); setQuantity(""); setPrice(""); setPhoto(null);
      setFormOpen(false);
      setNotice("Produto cadastrado.");
      await load();
    } catch (error) {
      console.error("Falha na comunicação ao cadastrar produto:", error);
      setLoadError("Não foi possível confirmar o cadastro. Atualize o estoque antes de tentar novamente.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function withdraw(product: Product, count = 1, clearSelection = false) {
    if (busyRef.current || product.quantity < 1) return;
    busyRef.current = true;
    setBusy(true);
    setActionError("");
    setNotice("");
    try {
      if (demoMode) {
        const now = new Date().toISOString();
        setData((current) => ({
          ...current,
          products: current.products.map((item) => item.id === product.id ? { ...item, quantity: item.quantity - count, lastKind: "saida", lastAt: now } : item),
          movements: [{ id: `demo-movement-${Date.now()}`, productName: product.name, kind: "saida", quantity: count, createdAt: now }, ...current.movements],
        }));
        if (clearSelection) { setWithdrawalId(""); setWithdrawalQuantity("1"); }
        setNotice(`${count} ${count === 1 ? "unidade retirada" : "unidades retiradas"} somente da prévia local.`);
        await load();
        return;
      }
      const response = await fetch("/api/portal-estoque", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, quantity: count }),
      });
      const result = await response.json();
      if (!response.ok) {
        setActionError(result.error || "Não foi possível retirar o produto.");
        if (response.status === 409) await load();
        return;
      }
      if (result.id !== product.id) throw new Error("Resposta inválida ao retirar o produto.");
      if (clearSelection) { setWithdrawalId(""); setWithdrawalQuantity("1"); }
      setNotice(`${count} ${count === 1 ? "unidade retirada" : "unidades retiradas"} do estoque.`);
      await load();
    } catch (error) {
      console.error("Falha na comunicação ao retirar produto:", error);
      setLoadError("Não foi possível confirmar a retirada. Atualize o estoque antes de tentar novamente.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const totalItems = data.products.reduce((sum, product) => sum + BigInt(product.quantity), BigInt(0));
  const totalCost = data.products.reduce((sum, product) => sum + BigInt(product.quantity) * BigInt(product.unitPriceCents), BigInt(0));
  const emptyCount = data.products.filter((product) => product.quantity === 0).length;
  const selectedProduct = data.products.find((product) => product.id === selectedId);
  const photoSource = (product: Product) => demoMode ? demoPhotos[product.id] : `/api/portal-estoque/foto?id=${encodeURIComponent(product.id)}`;
  const withdrawalProducts = data.products.filter((product) => searchKey(product.name).includes(searchKey(withdrawalQuery.trim()))
    && (!withdrawalCategory || product.category.trim().toLocaleLowerCase("pt-BR") === withdrawalCategory.toLocaleLowerCase("pt-BR")));
  const withdrawalProduct = withdrawalProducts.find((product) => product.id === withdrawalId);
  const filteredProducts = data.products.filter((product) => searchKey(product.name).includes(searchKey(query.trim()))
    && (!categoryFilter || product.category.trim().toLocaleLowerCase("pt-BR") === categoryFilter.toLocaleLowerCase("pt-BR")));
  const available = !loading && !loadError;
  const cards = [
    { label: "Total de Itens", value: totalItems.toLocaleString("pt-BR"), icon: Package, background: "bg-[#faf3ec]" },
    { label: "Baixo Estoque", value: String(emptyCount), icon: AlertTriangle, background: "bg-[#fcece5]" },
    { label: "Custo em Estoque", value: money(totalCost), icon: Coins, background: "bg-[#fbf0e5]" },
  ];

  return (
    <section aria-label="Controle de estoque" className="min-w-0 flex-1 bg-[#f7ede6] p-4 text-[#513121] sm:p-6">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-5">
          <div className="flex items-center gap-2 text-[#773b1c]">
            <Box className="size-7 shrink-0" aria-hidden="true" />
            <h1 className="font-serif text-3xl font-bold leading-tight sm:text-4xl">Controle de Estoque</h1>
          </div>
          <p className="mt-1 text-sm text-[#6e5c52]">Acompanhe produtos, quantidades e movimentações do estoque.</p>
          {demoMode && <p className="mt-3 rounded-lg border border-[#d6b8a3] bg-white/70 px-3 py-2 text-sm text-[#786154]">Prévia local com dados demonstrativos. As alterações não são salvas nem enviadas ao portal.</p>}
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          {cards.map(({ label, value, icon: Icon, background }) => (
            <div key={label} className={`flex min-h-[92px] items-center gap-4 rounded-xl border border-[#ead8ca] p-4 shadow-[0_3px_8px_rgba(87,48,25,0.07)] ${background}`}>
              <Icon className="size-7 shrink-0 text-[#bb7426]" aria-hidden="true" />
              <div><p className="text-sm font-medium">{label}</p><p className="mt-1 font-serif text-3xl font-bold text-[#5b2b1c]">{available ? value : "—"}</p>{label === "Baixo Estoque" && <p className="text-xs text-[#8b684f]">Produtos com estoque zerado</p>}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[#ead8ca] bg-[#fbf6f1] p-3 shadow-[0_3px_8px_rgba(87,48,25,0.07)]">
          <div className="relative min-w-[180px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#8c7770]" aria-hidden="true" />
            <input aria-label="Buscar produto" placeholder="Buscar produto..." value={query} onChange={(event) => setQuery(event.target.value)} className={`${fieldClass} pl-9 placeholder:text-[#8c7770]`} />
          </div>
          <details ref={categoryMenuRef} className="relative">
            <summary className="flex min-w-[110px] cursor-pointer list-none items-center justify-between gap-3 rounded-lg border border-[#dfd0c6] bg-[#faf7f5] px-3 py-2 text-sm text-[#65524a] [&::-webkit-details-marker]:hidden">
              Categoria<ChevronDown className="size-4" aria-hidden="true" />
            </summary>
            <div className="absolute left-0 z-20 mt-2 w-64 rounded-lg border border-[#dfd0c6] bg-[#fbf6f1] p-3 shadow-lg">
              <p className="text-xs font-semibold text-[#786154]">Categorias cadastradas</p>
              {data.categories.length ? <ul className="mt-2 max-h-32 space-y-1 overflow-y-auto text-sm">{data.categories.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-2 text-sm text-[#917969]">{available ? "Nenhuma categoria cadastrada." : "Categorias indisponíveis."}</p>}
              {!categoryFormOpen ? <button type="button" disabled={!available || busy} onClick={() => { setCategoryError(""); setCategoryFormOpen(true); }} className="mt-3 flex items-center gap-1 text-sm font-semibold text-[#89491e] disabled:opacity-50"><Plus className="size-4" aria-hidden="true" /> Criar categoria</button> : (
                <form onSubmit={(event) => { event.preventDefault(); void createCategory(newCategory); }} className="mt-3 border-t border-[#ead8ca] pt-3">
                  <label className="text-sm font-semibold">Nome da categoria<input required maxLength={80} disabled={busy || !available} value={newCategory} onChange={(event) => setNewCategory(event.target.value)} className={`${fieldClass} mt-1`} /></label>
                  {categoryError && <p role="alert" className="mt-2 text-sm text-red-800">{categoryError}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="submit" disabled={busy || !available} className={buttonClass}>{busy ? "Salvando..." : "Salvar categoria"}</button>
                    <button type="button" disabled={busy} onClick={() => { setCategoryFormOpen(false); setCategoryError(""); }} className="text-sm underline">Cancelar</button>
                  </div>
                </form>
              )}
            </div>
          </details>
          <label>
            <span className="sr-only">Ordenar por categoria</span>
            <select aria-label="Ordenar por categoria" disabled={!available || busy} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="max-w-56 rounded-lg border border-[#dfd0c6] bg-[#faf7f5] px-3 py-2 text-sm text-[#65524a] disabled:opacity-50">
              <option value="">Ordenar por: todas</option>
              {data.categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <button type="button" disabled={!available || busy} onClick={() => { setSelectedId(null); setWithdrawalOpen(false); setActionError(""); setNotice(""); setFormOpen(true); }} className={`ml-auto flex items-center gap-2 ${buttonClass}`}>
            <Plus className="size-4" aria-hidden="true" /> Novo Produto
          </button>
          <button type="button" disabled={!available || busy} aria-expanded={withdrawalOpen} onClick={() => { setFormOpen(false); setSelectedId(null); setActionError(""); setNotice(""); setWithdrawalOpen((open) => !open); }} className={`flex items-center gap-2 ${buttonClass}`}>
            <Minus className="size-4" aria-hidden="true" /> Retirada de produto
          </button>
        </div>

        {loading && <p role="status" className="mt-4 text-sm">Carregando estoque...</p>}
        {loadError && <p role="alert" className="mt-4 text-sm text-red-800">{loadError} <button type="button" onClick={() => void load()} className="font-semibold underline">Atualizar estoque</button></p>}
        {actionError && <p role="alert" className="mt-4 text-sm text-red-800">{actionError}</p>}
        {notice && <p role="status" className="mt-4 text-sm text-[#42632b]">{notice}</p>}

        {withdrawalOpen && <form onSubmit={(event) => {
          event.preventDefault();
          const count = Number(withdrawalQuantity);
          if (!withdrawalProduct) { setActionError("Selecione um produto para retirada."); return; }
          if (withdrawalProduct.quantity === 0) { setActionError("Produto sem estoque."); return; }
          if (!withdrawalQuantity.trim() || !Number.isSafeInteger(count) || count < 1 || count > withdrawalProduct.quantity) {
            setActionError(`Informe uma quantidade inteira entre 1 e ${withdrawalProduct.quantity}, conforme o estoque disponível.`);
            return;
          }
          void withdraw(withdrawalProduct, count, true);
        }} noValidate className={`${panelClass} mt-4`}>
          <h2 className="font-serif text-xl font-bold text-[#663421]">Retirada de produto</h2>
          <fieldset disabled={busy || !available} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-sm font-semibold">Buscar produto para retirada<input value={withdrawalQuery} onChange={(event) => { setWithdrawalQuery(event.target.value); setWithdrawalId(""); }} className={`${fieldClass} mt-1`} placeholder="Nome do produto" /></label>
            <label className="text-sm font-semibold">Categoria da retirada<select value={withdrawalCategory} onChange={(event) => { setWithdrawalCategory(event.target.value); setWithdrawalId(""); }} className={`${fieldClass} mt-1`}><option value="">Todas as categorias</option>{data.categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label className="text-sm font-semibold">Quantidade a retirar<input type="number" min="1" max={withdrawalProduct?.quantity || 1000000} step="1" value={withdrawalQuantity} onChange={(event) => setWithdrawalQuantity(event.target.value)} className={`${fieldClass} mt-1`} /></label>
          </fieldset>
          {withdrawalProducts.length ? <div role="group" aria-label="Produtos encontrados para retirada" className="mt-4 max-h-48 space-y-2 overflow-y-auto">
            {withdrawalProducts.map((product) => <button key={product.id} type="button" disabled={busy || !available} aria-pressed={product.id === withdrawalId} onClick={() => { setWithdrawalId(product.id); setActionError(""); }} className={`block w-full rounded-lg border px-3 py-2 text-left text-sm disabled:opacity-50 ${product.id === withdrawalId ? "border-[#a7612a] bg-[#f0e1d6]" : "border-[#dfd0c6] bg-white"}`}>
              <span className="font-semibold">{product.name}</span><span className="ml-2 text-[#786154]">{product.category} · {product.quantity} un.</span>
            </button>)}
          </div> : <p className="mt-3 text-sm text-[#786154]">Nenhum produto encontrado.</p>}
          {withdrawalProduct && <p className="mt-3 text-sm text-[#786154]">Selecionado: {withdrawalProduct.name} · {withdrawalProduct.quantity} unidade(s) disponível(is).</p>}
          <button type="submit" disabled={busy || !available} className={`mt-4 ${buttonClass}`}>{busy ? "Retirando..." : "Confirmar retirada"}</button>
        </form>}

        {formOpen && <form onSubmit={createProduct} onPaste={(event) => {
          const file = Array.from(event.clipboardData.files).find((item) => item.type.startsWith("image/"));
          if (file) { event.preventDefault(); choosePhoto(file); }
        }} className={`${panelClass} mt-4`}>
          <h2 className="font-serif text-xl font-bold text-[#663421]">Novo Produto</h2>
          <fieldset disabled={busy || !available} className="mt-4">
            <div tabIndex={0} aria-label="Colar foto do produto" className="flex max-w-md flex-col items-center gap-2 rounded-lg border-2 border-dashed border-[#d6b8a3] bg-white p-4 text-center focus:outline focus:outline-2 focus:outline-[#a7612a]">
              {photo ? <Image src={photo} alt="Prévia da foto do produto" width={160} height={160} unoptimized className="h-32 w-32 rounded-lg object-contain" /> : <ImagePlus className="size-10 text-[#a7612a]" aria-hidden="true" />}
              <p className="text-sm font-semibold">Cole a foto aqui ou selecione uma imagem</p>
              <p className="text-xs text-[#786154]">Opcional · PNG, JPEG ou WebP · até 1 MB</p>
              <label className="cursor-pointer rounded-lg border border-[#dfd0c6] px-3 py-2 text-sm font-semibold">
                Escolher foto
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) choosePhoto(file);
                  event.currentTarget.value = "";
                }} />
              </label>
              {photo && <button type="button" onClick={() => { ++photoReadId.current; setPhoto(null); setActionError(""); }} className="text-sm underline">Remover foto</button>}
              {photoReading && <p role="status" className="text-sm">Carregando foto...</p>}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm font-semibold">Nome do produto<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={`${fieldClass} mt-1`} /></label>
            <div className="text-sm font-semibold">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="stock-product-category">Categoria</label>
                <button type="button" aria-label="Adicionar categoria" title="Adicionar categoria" disabled={busy || !available} onClick={() => { setCategoryError(""); setProductCategoryFormOpen((open) => !open); }} className="inline-flex size-7 items-center justify-center rounded-md border border-[#dfd0c6] text-[#89491e] hover:bg-[#f5e8de] disabled:opacity-50">
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
              <input id="stock-product-category" required maxLength={80} list="stock-categories" value={category} onChange={(event) => setCategory(event.target.value)} className={`${fieldClass} mt-1`} />
              <datalist id="stock-categories">{data.categories.map((item) => <option key={item} value={item} />)}</datalist>
              {productCategoryFormOpen && <div className="mt-2 rounded-lg border border-[#ead8ca] bg-white p-2">
                <label htmlFor="new-stock-product-category" className="text-xs font-semibold">Nova categoria</label>
                <input id="new-stock-product-category" required maxLength={80} value={newCategory} onChange={(event) => setNewCategory(event.target.value)} className={`${fieldClass} mt-1`} />
                {categoryError && <p role="alert" className="mt-1 text-xs text-red-800">{categoryError}</p>}
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy || !available} onClick={() => void createCategory(newCategory, true)} className={`${buttonClass} px-3 py-1.5`}>{busy ? "Salvando..." : "Salvar"}</button>
                  <button type="button" disabled={busy} onClick={() => { setProductCategoryFormOpen(false); setCategoryError(""); }} className="rounded-lg border border-[#dfd0c6] px-3 py-1.5 text-xs font-semibold">Cancelar</button>
                </div>
              </div>}
            </div>
            <label className="text-sm font-semibold">Quantidade<input required type="number" min="0" max="1000000" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} className={`${fieldClass} mt-1`} /></label>
            <label className="text-sm font-semibold">Preço unitário (R$)<input required inputMode="decimal" placeholder="0,00" value={price} onChange={(event) => setPrice(event.target.value)} className={`${fieldClass} mt-1`} /></label>
            </div>
          </fieldset>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" disabled={busy || !available || photoReading} className={buttonClass}>{busy ? "Salvando..." : "Salvar produto"}</button>
            <button type="button" disabled={busy} onClick={() => { setFormOpen(false); setActionError(""); }} className="rounded-lg border border-[#dfd0c6] px-4 py-2 text-sm font-semibold">Cancelar</button>
          </div>
        </form>}

        {available && selectedProduct && <section aria-label="Detalhes do produto" className={`${panelClass} mt-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">{selectedProduct.hasPhoto && photoSource(selectedProduct) && <Image src={photoSource(selectedProduct)} alt={`Foto de ${selectedProduct.name}`} width={80} height={80} unoptimized className="size-20 rounded-lg object-cover" />}<div><h2 className="font-serif text-xl font-bold text-[#663421]">{selectedProduct.name}</h2><p className="mt-1 text-sm">{selectedProduct.category} · {selectedProduct.quantity} un. · {money(BigInt(selectedProduct.unitPriceCents))} por unidade</p></div></div>
            <button type="button" onClick={() => setSelectedId(null)} className="text-sm underline">Fechar</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={busy || selectedProduct.quantity === 0} onClick={() => void withdraw(selectedProduct)} className={buttonClass}>{busy ? "Retirando..." : "Retirar produto"}</button>
            <span className="text-sm text-[#786154]">{selectedProduct.quantity === 0 ? "Produto sem estoque." : "Retira uma unidade por vez."}</span>
          </div>
        </section>}

        <div className="mt-4 overflow-x-auto rounded-xl border border-[#ead8ca] bg-[#fbf6f1] p-2 shadow-[0_3px_8px_rgba(87,48,25,0.07)]">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-[#f0e1d6] text-[#513121]">
              <tr>{columns.map((column) => <th key={column} scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">{column}</th>)}</tr>
            </thead>
            <tbody>
              {available && filteredProducts.map((product) => <tr key={product.id} className="border-b border-[#ead8ca]">
                <td className="px-3 py-3"><div className="flex items-center gap-2">
                  {product.hasPhoto && photoSource(product) && <>
                    <Image src={photoSource(product)} alt={`Foto de ${product.name}`} width={48} height={48} unoptimized className="size-12 shrink-0 rounded object-cover" />
                    <button type="button" aria-label={`Ampliar foto de ${product.name}`} title="Ampliar foto" onClick={() => setExpandedPhoto({ name: product.name, src: photoSource(product) })} className="rounded-md border border-[#dfd0c6] p-1.5 text-[#89491e] hover:bg-[#f5e8de]"><Maximize2 className="size-4" aria-hidden="true" /></button>
                  </>}
                  <button type="button" onClick={() => { setFormOpen(false); setActionError(""); setNotice(""); setSelectedId(product.id); }} className="font-semibold text-[#89491e] underline">{product.name}</button>
                </div></td>
                <td className="px-3 py-3">{product.category}</td>
                <td className="px-3 py-3">{product.quantity} un.</td>
                <td className="px-3 py-3">{money(BigInt(product.unitPriceCents))}</td>
                <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${product.quantity === 0 ? "bg-[#fbe0d8] text-[#a12d1c]" : "bg-[#e1edd8] text-[#41652e]"}`}>{product.quantity === 0 ? "Esgotado" : "OK"}</span></td>
                <td className="whitespace-nowrap px-3 py-3">{product.lastKind === "cadastro" ? "Cadastro" : "Saída"} · {movementDate(product.lastAt)}</td>
              </tr>)}
              {available && !filteredProducts.length && <tr><td colSpan={columns.length} className="h-36 px-3 text-center text-sm text-[#917969]">{query.trim() || categoryFilter ? "Nenhum produto encontrado." : "Nenhum produto cadastrado."}</td></tr>}
            </tbody>
          </table>
        </div>
        {expandedPhoto && <PhotoDialog name={expandedPhoto.name} src={expandedPhoto.src} onClose={() => setExpandedPhoto(null)} />}

        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          <section className={panelClass}>
            <div className="flex items-center justify-between gap-2 border-b border-[#ead8ca] pb-3">
              <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#663421]"><Clock3 className="size-5" aria-hidden="true" /> Movimentações Recentes</h2>
              <button type="button" disabled title="Disponível futuramente" className="cursor-not-allowed whitespace-nowrap text-xs font-semibold text-[#9a6948]">Ver todas ›</button>
            </div>
            {available && data.movements.length ? <ul className="divide-y divide-[#ead8ca]">{data.movements.map((movement) => <li key={movement.id} className="py-3 text-sm"><strong>{movement.kind === "cadastro" ? "Cadastro" : "Saída"}:</strong> {movement.quantity} un. de {movement.productName}<span className="mt-1 block text-xs text-[#917969]">{movementDate(movement.createdAt)}</span></li>)}</ul> : <p className="flex min-h-36 items-center justify-center text-center text-sm text-[#917969]">{available ? "Nenhuma movimentação registrada." : "Movimentações indisponíveis."}</p>}
          </section>
          <section className={panelClass}>
            <h2 className="flex items-center gap-2 border-b border-[#ead8ca] pb-3 font-serif text-lg font-bold text-[#663421]"><Bell className="size-5" aria-hidden="true" /> Alertas Inteligentes</h2>
            <p className="flex min-h-36 items-center justify-center text-center text-sm text-[#917969]">{available ? (emptyCount ? `${emptyCount} ${emptyCount === 1 ? "produto com estoque zerado" : "produtos com estoque zerado"}.` : "Nenhum produto com estoque zerado.") : "Alertas indisponíveis."}</p>
          </section>
          <section className={panelClass}>
            <h2 className="flex items-center gap-2 border-b border-[#ead8ca] pb-3 font-serif text-lg font-bold text-[#663421]"><PieChart className="size-5" aria-hidden="true" /> Consumo por Categoria</h2>
            <div className="flex min-h-36 flex-wrap items-center justify-center gap-5 py-4">
              <div aria-hidden="true" className="grid size-28 shrink-0 place-items-center rounded-full border-[18px] border-[#eddfd4] font-serif text-2xl font-bold text-[#8e6e5d]">—</div>
              <p className="text-sm text-[#917969]">Funcionalidade ainda não disponível.</p>
            </div>
          </section>
        </div>
      </div>
    </section>
  );
}
