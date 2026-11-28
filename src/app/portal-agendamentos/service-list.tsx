"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { ChevronDown, ChevronUp, Download, Pencil, Plus, Search, Trash2 } from "lucide-react";
import ServiceForm from "./service-form";
import type { PortalService } from "./portal-service";
import "./appointment-print.css";

const button = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm text-[#333] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50";

function priceLabel(price: number | null) {
  return price === null ? "Não informado" : (price / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours ? `${hours} h` : "", remainder ? `${remainder} min` : ""].filter(Boolean).join(" ");
}

export default function ServiceList() {
  const [services, setServices] = useState<PortalService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [form, setForm] = useState<"new" | PortalService | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/portal-servicos", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível carregar os serviços."); return; }
      setServices(result.services);
    } catch (error) {
      if (!signal?.aborted) { console.error("Falha ao carregar serviços:", error); setError("Não foi possível carregar os serviços. Verifique a conexão."); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const cleanup = () => setPrinting(false);
    window.addEventListener("afterprint", cleanup);
    return () => window.removeEventListener("afterprint", cleanup);
  }, []);

  const filtered = services.filter((service) => service.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(query.trim()); setSelected([]); setPage(0);
  }

  function printServices() {
    setPrintError("");
    try {
      flushSync(() => setPrinting(true));
      window.print();
    } catch (error) {
      console.error("Falha ao abrir impressão dos serviços:", error);
      setPrinting(false);
      setPrintError("Não foi possível abrir a impressão. Tente novamente.");
    }
  }

  async function remove(ids: string[]) {
    if (!ids.length || ids.length > 100 || busy || loading || error || !window.confirm(`Excluir ${ids.length} serviço(s)? Eles deixarão de estar disponíveis para novos agendamentos. Os agendamentos existentes serão preservados.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/portal-servicos", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível excluir os serviços."); return; }
      setSelected([]); setNotice(`${result.deleted} serviço(s) excluído(s).`); await load();
    } catch (error) {
      console.error("Falha ao excluir serviços:", error);
      setError("Não foi possível confirmar a exclusão. Atualize a listagem.");
    } finally { setBusy(false); }
  }

  if (form) return <section className="min-w-0 flex-1 p-3 sm:p-5"><div className="rounded-xl bg-white p-4 sm:p-6">
    <ServiceForm editing={form === "new" ? undefined : form} onBack={() => setForm(null)} onSaved={() => { setForm(null); setNotice("Serviço salvo."); void load(); }} />
  </div></section>;

  return <section aria-labelledby="services-title" className="min-w-0 flex-1 p-3 sm:p-5">
    <div className="rounded-xl bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="services-title" className="text-base font-semibold">Serviços</h1>
        <button type="button" aria-expanded={filtersVisible} aria-controls="service-filters" onClick={() => setFiltersVisible((value) => !value)} className="inline-flex items-center gap-1 text-sm hover:text-[#398dcc]">
          {filtersVisible ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} {filtersVisible ? "Esconder filtros" : "Mostrar filtros"}
        </button>
      </div>
      <form id="service-filters" hidden={!filtersVisible} onSubmit={applySearch} className="mt-5">
        <label htmlFor="service-search" className="mb-1.5 flex items-center gap-1 text-sm font-semibold"><Search className="size-4" /> Procurar por nome:</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="service-search" value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 w-full rounded-lg border border-[#d9dce1] bg-white px-3 text-sm outline-none focus:border-[#398dcc] sm:max-w-md" />
          <button type="submit" className="rounded-lg bg-[#398dcc] px-8 py-2.5 text-sm font-semibold text-white hover:bg-[#287bb9]">Buscar</button>
          <button type="button" onClick={() => { setQuery(""); setSearch(""); setSelected([]); setPage(0); }} className={button}>Exibir todos</button>
        </div>
      </form>
      <div className="my-6 flex flex-wrap gap-2">
        <button type="button" onClick={() => { setError(""); setForm("new"); }} className="inline-flex items-center gap-2 rounded-lg bg-[#398dcc] px-4 py-2 text-sm font-semibold text-white hover:bg-[#287bb9]"><Plus className="size-4" /> Novo serviço</button>
        <button type="button" disabled={!selected.length || selected.length > 100 || busy || loading || !!error} onClick={() => void remove(selected)} className="inline-flex items-center gap-2 rounded-lg bg-[#ef5659] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Trash2 className="size-4" /> Remover selecionados ({selected.length})</button>
        <button type="button" disabled={loading || !!error || !filtered.length} onClick={printServices} className={`${button} inline-flex items-center gap-2`}><Download className="size-4" /> Salvar em PDF</button>
      </div>
      {printError && <p role="alert" className="mb-3 text-sm text-red-700">{printError}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Tentar novamente</button></p>}
      {notice && <p role="status" className="mb-3 text-sm text-green-700">{notice}</p>}
      {loading && <p role="status" className="mb-3 text-sm">Carregando serviços...</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-y bg-[#f6f6f6] text-xs uppercase text-[#555]"><tr>
            <th className="p-3"><input type="checkbox" aria-label="Selecionar serviços desta página" checked={visible.length > 0 && visible.every((item) => selected.includes(item.id))} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...visible.map((item) => item.id)])] : current.filter((id) => !visible.some((item) => item.id === id)))} /></th>
            {["Nome", "Preço", "Tempo", "Ações"].map((title) => <th key={title} scope="col" className="p-3">{title}</th>)}
          </tr></thead>
          <tbody>{visible.map((service) => <tr key={service.id} className="border-b">
            <td className="p-3"><input type="checkbox" aria-label={`Selecionar ${service.name}`} checked={selected.includes(service.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, service.id] : current.filter((id) => id !== service.id))} /></td>
            <td className="p-3 font-semibold text-[#398dcc]">{service.name}</td><td className="p-3">{priceLabel(service.priceCents)}</td><td className="p-3">{durationLabel(service.durationMinutes)}</td>
            <td className="p-3"><div className="flex gap-3"><button type="button" aria-label={`Editar ${service.name}`} onClick={() => { setError(""); setForm(service); }} className="text-[#10a9bf] hover:underline"><Pencil className="size-4" /></button><button type="button" aria-label={`Excluir ${service.name}`} disabled={busy || loading || !!error} onClick={() => void remove([service.id])} className="text-[#ef5659] disabled:opacity-50"><Trash2 className="size-4" /></button></div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!loading && !error && !filtered.length && <p className="bg-[#f7f7f7] p-10 text-center text-sm text-[#666]">Nenhum serviço encontrado.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label>Mostrar <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className="rounded border p-1"><option>10</option><option>25</option><option>50</option></select> serviços</label>
        <span>{filtered.length} resultado(s)</span>
        <div className="flex items-center gap-2"><button type="button" className={button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button></div>
      </div>
    </div>
    {printing && createPortal(
      <div className="portal-print-report">
        <h1>Bronze Up — Serviços</h1>
        <p>Resultados: {filtered.length}</p>
        {search && <p>Filtro: Nome: {search}</p>}
        <table>
          <thead><tr><th>Nome</th><th>Preço</th><th>Tempo</th></tr></thead>
          <tbody>{filtered.map((service) => <tr key={service.id}>
            <td>{service.name}</td><td>{priceLabel(service.priceCents)}</td><td>{durationLabel(service.durationMinutes)}</td>
          </tr>)}</tbody>
        </table>
      </div>,
      document.body,
    )}
  </section>;
}
