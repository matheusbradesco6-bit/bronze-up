"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { Download, PackageSearch, Pencil, Plus, Trash2 } from "lucide-react";
import PackageForm from "./package-form";
import type { PortalPackage } from "./portal-package";
import "./appointment-print.css";

const button = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm text-[#333] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50";
const priceLabel = (price: number) => (price / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function PackageList() {
  const [packages, setPackages] = useState<PortalPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [form, setForm] = useState<"new" | PortalPackage | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");

  const load = useCallback(async (signal?: AbortSignal, focusId?: string) => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/portal-pacotes", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível carregar os pacotes."); return; }
      setPackages(result.packages);
      if (focusId) {
        const index = result.packages.findIndex((item: PortalPackage) => item.id === focusId);
        if (index >= 0) setPage(Math.floor(index / 10));
        else setNotice("Pacote salvo, mas não foi encontrado na listagem atual.");
      }
    } catch (error) {
      if (!signal?.aborted) { console.error("Falha ao carregar pacotes:", error); setError("Não foi possível carregar os pacotes. Verifique a conexão."); }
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

  const filtered = packages.filter((item) => item.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  const lastPage = Math.max(0, Math.ceil(filtered.length / 10) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * 10, (currentPage + 1) * 10);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSearch(query.trim()); setSelected([]); setPage(0);
  }
  function printPackages() {
    setPrintError("");
    try { flushSync(() => setPrinting(true)); window.print(); }
    catch (error) { console.error("Falha ao abrir impressão dos pacotes:", error); setPrinting(false); setPrintError("Não foi possível abrir a impressão. Tente novamente."); }
  }
  async function remove(ids: string[]) {
    if (!ids.length || ids.length > 100 || busy || loading || error || !window.confirm(`Excluir ${ids.length} pacote(s)? Esta ação não pode ser desfeita.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/portal-pacotes", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível excluir os pacotes."); return; }
      setSelected([]); setNotice(`${result.deleted} pacote(s) excluído(s).`); await load();
    } catch (error) { console.error("Falha ao excluir pacotes:", error); setError("Não foi possível confirmar a exclusão. Atualize a listagem."); }
    finally { setBusy(false); }
  }

  if (form) return <section className="min-w-0 flex-1 p-3 sm:p-5"><div className="rounded-xl bg-white p-4 sm:p-6">
    <PackageForm editing={form === "new" ? undefined : form} onBack={() => setForm(null)} onSaved={(item) => {
      setForm(null); setQuery(""); setSearch(""); setSelected([]);
      const updated = [...packages.filter((entry) => entry.id !== item.id), item].sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id));
      setPackages(updated); setPage(Math.floor(updated.findIndex((entry) => entry.id === item.id) / 10));
      setNotice("Pacote salvo."); void load(undefined, item.id);
    }} />
  </div></section>;

  return <section aria-labelledby="packages-title" className="min-w-0 flex-1 p-3 sm:p-5">
    <div className="rounded-xl bg-white p-4 sm:p-6">
      <h1 id="packages-title" className="text-base font-semibold">Serviços / Pacotes</h1>
      <h2 className="mt-8 text-lg font-semibold">Crie novos pacotes ou edite os já existentes</h2>
      <form onSubmit={applySearch} className="mt-6">
        <label htmlFor="package-search" className="mb-1.5 block text-sm">Busca de pacotes</label>
        <div className="flex flex-wrap gap-2">
          <input id="package-search" placeholder="Buscar" value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 w-full rounded-lg border border-[#d9dce1] px-3 text-sm outline-none focus:border-[#398dcc] sm:max-w-xl" />
          <button type="submit" className="rounded-lg bg-[#398dcc] px-5 py-2 text-sm font-semibold text-white hover:bg-[#287bb9]">Buscar</button>
          <button type="button" className={button} onClick={() => { setQuery(""); setSearch(""); setSelected([]); setPage(0); }}>Exibir todos</button>
        </div>
      </form>
      <div className="my-7 flex flex-wrap gap-2">
        <button type="button" onClick={() => { setError(""); setForm("new"); }} className="inline-flex items-center gap-2 rounded-lg bg-[#398dcc] px-4 py-2 text-sm font-semibold text-white"><Plus className="size-4" /> Criar pacote</button>
        <button type="button" disabled={!selected.length || selected.length > 100 || busy || loading || !!error} onClick={() => void remove(selected)} className="inline-flex items-center gap-2 rounded-lg bg-[#ef5659] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Trash2 className="size-4" /> Excluir ({selected.length})</button>
        <button type="button" disabled={loading || !!error || !filtered.length} onClick={printPackages} className={`${button} ml-auto inline-flex items-center gap-2`}><Download className="size-4" /> Salvar em PDF</button>
      </div>
      {printError && <p role="alert" className="mb-3 text-sm text-red-700">{printError}</p>}
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Tentar novamente</button></p>}
      {notice && <p role="status" className="mb-3 text-sm text-green-700">{notice}</p>}
      {loading && <p role="status" className="mb-3 text-sm">Carregando pacotes...</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
        <thead className="border-y bg-[#f6f6f6] text-xs uppercase text-[#555]"><tr>
          <th className="p-3"><input type="checkbox" aria-label="Selecionar pacotes desta página" checked={visible.length > 0 && visible.every((item) => selected.includes(item.id))} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...visible.map((item) => item.id)])] : current.filter((id) => !visible.some((item) => item.id === id)))} /></th>
          <th scope="col" className="p-3">Pacote</th><th scope="col" className="p-3">Valor</th><th scope="col" className="p-3">Ações</th>
        </tr></thead>
        <tbody>{visible.map((item) => <tr key={item.id} className="border-b">
          <td className="p-3"><input type="checkbox" aria-label={`Selecionar ${item.name}`} checked={selected.includes(item.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /></td>
          <td className="p-3"><span className="font-semibold text-[#398dcc]">{item.name}</span><p className="mt-1 text-xs text-[#666]">{item.items.map((service) => `${service.name}: ${service.sessions} sessão(ões)`).join(" · ")}</p></td>
          <td className="p-3">{priceLabel(item.priceCents)}</td>
          <td className="p-3"><div className="flex gap-3"><button type="button" aria-label={`Editar ${item.name}`} onClick={() => { setError(""); setForm(item); }} className="text-[#10a9bf]"><Pencil className="size-4" /></button><button type="button" aria-label={`Excluir ${item.name}`} disabled={busy || loading || !!error} onClick={() => void remove([item.id])} className="text-[#ef5659] disabled:opacity-50"><Trash2 className="size-4" /></button></div></td>
        </tr>)}</tbody>
      </table></div>
      {!loading && !error && !filtered.length && <div className="border-b px-4 py-12 text-center text-[#666]"><PackageSearch aria-hidden="true" className="mx-auto mb-4 size-12 text-[#a2b9c9]" /><p className="text-xl">Não encontramos pacotes</p><p className="mt-2 text-sm">Busque por outro nome ou crie um novo pacote.</p></div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><span>{filtered.length} resultado(s)</span><div className="flex items-center gap-2"><button type="button" className={button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button></div></div>
    </div>
    {printing && createPortal(<div className="portal-print-report">
      <h1>Bronze Up — Pacotes</h1><p>Resultados: {filtered.length}</p>{search && <p>Filtro: Nome: {search}</p>}
      <table><thead><tr><th>Pacote</th><th>Serviços e sessões</th><th>Valor</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.items.map((service) => `${service.name}: ${service.sessions} sessão(ões)`).join(", ")}</td><td>{priceLabel(item.priceCents)}</td></tr>)}</tbody></table>
    </div>, document.body)}
  </section>;
}
