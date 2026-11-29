"use client";

import { useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import type { PortalBlock } from "./portal-block";

const fieldClass = "h-10 w-full rounded-lg border border-[#d9dce1] bg-white px-3 text-sm text-[#333] outline-none focus:border-[#398dcc]";

export default function BlocksList({ onCreate, blocks, loading, loadError, onRetry }: { onCreate: () => void; blocks: PortalBlock[]; loading: boolean; loadError: string; onRetry: () => void }) {
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filters, setFilters] = useState({ start: "", end: "" });
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const filtered = blocks.filter((block) => (!filters.start || block.end > `${filters.start}T00:00`) && (!filters.end || block.start.slice(0, 10) <= filters.end));
  const visibleSelected = filtered.filter((block) => selected.includes(block.id));
  const selectedSeries = blocks.filter((block) => selected.includes(block.id) && block.seriesId).map((block) => block.id);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      setError("A data de início deve ser anterior ou igual à data de fim.");
      setMessage("");
      return;
    }
    setError("");
    setMessage("");
    setFilters({ start: startDate, end: endDate });
    setSelected([]);
  }

  function clear() {
    setStartDate("");
    setEndDate("");
    setError("");
    setMessage("");
    setFilters({ start: "", end: "" });
    setSelected([]);
  }

  async function remove(scope: "occurrences" | "series") {
    const ids = scope === "series" ? selectedSeries : selected;
    if (!ids.length || removing) return;
    if (ids.length > 100) {
      setError("Selecione no máximo 100 bloqueios por vez.");
      return;
    }
    if (!window.confirm(scope === "series" ? "Remover todas as ocorrências das repetições selecionadas, inclusive fora do filtro? Os horários serão liberados." : `Remover ${ids.length} bloqueio(s) selecionado(s)? Os horários serão liberados.`)) return;
    setRemoving(true);
    setError("");
    try {
      const response = await fetch("/api/portal-bloqueios", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, scope }) });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível remover os bloqueios.");
        return;
      }
      setSelected((current) => scope === "series" ? current.filter((id) => !ids.includes(id)) : []);
      setMessage("Bloqueios removidos.");
      onRetry();
    } catch (error) {
      console.error("Falha na comunicação ao remover bloqueios:", error);
      setError("Não foi possível confirmar a remoção. Atualize a listagem.");
    } finally { setRemoving(false); }
  }

  return (
    <section aria-labelledby="blocks-title" className="min-w-0 flex-1 p-3 sm:p-5">
      <div className="rounded-xl bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="blocks-title" className="text-base font-semibold">Agenda / Bloqueios</h1>
          <button type="button" aria-expanded={filtersVisible} aria-controls="block-filters" onClick={() => setFiltersVisible((visible) => !visible)} className="inline-flex items-center gap-1 text-sm hover:text-[#398dcc]">
            {filtersVisible ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            {filtersVisible ? "Esconder filtros" : "Mostrar filtros"}
          </button>
        </div>
        <p role="note" className="mt-4 rounded-lg border border-[#ead4a6] bg-[#fff9eb] px-4 py-3 text-sm text-[#72571f]">
          Os bloqueios afetam ambas as máquinas do portal. Para remover uma repetição inteira, selecione uma de suas ocorrências.
        </p>
        {loadError && <p role="alert" className="mt-3 text-sm text-red-700">{loadError} <button type="button" onClick={onRetry} className="underline">Tentar novamente</button></p>}
        <form id="block-filters" hidden={!filtersVisible} onSubmit={search} className="mt-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="block-list-start" className="mb-1.5 block text-sm font-semibold">Data Início</label>
              <input id="block-list-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="block-list-end" className="mb-1.5 block text-sm font-semibold">Data Fim</label>
              <input id="block-list-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} />
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" className="rounded-lg bg-[#398dcc] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#287bb9]">Buscar</button>
            <button type="button" onClick={clear} className="rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm hover:bg-[#f5f5f5]">Exibir todos</button>
          </div>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="mt-3 text-sm text-[#72571f]">{message}</p>}
        <div className="my-6 flex flex-wrap gap-2">
          <button type="button" disabled={!selected.length || removing || loading || !!loadError} onClick={() => void remove("occurrences")} className="inline-flex items-center gap-2 rounded-lg bg-[#ef5659] px-4 py-2 text-sm text-white disabled:opacity-50"><Trash2 className="size-4" /> Remover selecionados</button>
          <button type="button" disabled={!selectedSeries.length || removing || loading || !!loadError} onClick={() => void remove("series")} className="rounded-lg border border-[#ef5659] px-4 py-2 text-sm text-[#a12d30] disabled:opacity-50">Remover repetição inteira</button>
          <button type="button" onClick={onCreate} className="inline-flex items-center gap-2 rounded-lg bg-[#398dcc] px-4 py-2 text-sm font-semibold text-white hover:bg-[#287bb9]"><Plus className="size-4" /> Criar novo bloqueio</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="border-y border-[#dedede]">
              <tr>
                <th scope="col" className="px-3 py-4"><input type="checkbox" disabled={!filtered.length || loading || !!loadError} checked={filtered.length > 0 && visibleSelected.length === filtered.length} onChange={(event) => setSelected(event.target.checked ? filtered.map((block) => block.id) : [])} aria-label="Selecionar todos os bloqueios" /></th>
                {["Data Início", "Hora Início", "Data Fim", "Hora Fim"].map((heading) => <th key={heading} scope="col" className="px-3 py-4 font-semibold">{heading}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.map((block) => {
                const endDate = block.allDay ? new Date(Date.parse(`${block.end}:00Z`) - 86400000).toISOString().slice(0, 10) : block.end.slice(0, 10);
                return <tr key={block.id} className="border-b border-[#dedede]">
                  <td className="px-3 py-4"><input type="checkbox" aria-label={`Selecionar bloqueio ${block.start}`} checked={selected.includes(block.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, block.id] : current.filter((id) => id !== block.id))} /></td>
                  <td className="px-3 py-4">{block.start.slice(0, 10).split("-").reverse().join("/")}{block.seriesId && <span className="ml-1 text-xs text-[#666]">(repetição)</span>}</td>
                  <td className="px-3 py-4">{block.allDay ? "Dia inteiro" : block.start.slice(11)}</td>
                  <td className="px-3 py-4">{endDate.split("-").reverse().join("/")}</td>
                  <td className="px-3 py-4">{block.allDay ? "Dia inteiro" : block.end.slice(11)}</td>
                </tr>;
              })}
              {filtered.length === 0 && <tr><td colSpan={5} className="border-b border-[#dedede] bg-[#f6f6f6] px-4 py-16 text-center text-[#666]">{loading ? "Carregando bloqueios..." : loadError ? "Não foi possível carregar os bloqueios." : "Nenhum bloqueio encontrado."}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
