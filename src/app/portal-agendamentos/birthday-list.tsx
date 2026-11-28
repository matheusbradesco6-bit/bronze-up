"use client";

import { useCallback, useEffect, useState } from "react";
import { Cake, ChevronDown, ChevronUp, Search } from "lucide-react";
import type { PortalClient } from "./portal-client";

const button = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm text-[#333] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50";

function currentMonth() {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", month: "2-digit" }).format(new Date());
}

export default function BirthdayList({ onViewClient }: { onViewClient: (code: string) => void }) {
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [period, setPeriod] = useState<"month" | "all">("month");
  const [month, setMonth] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const request = new AbortController();
    const cancel = () => request.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    const timeout = window.setTimeout(() => request.abort(), 15000);
    try {
      const response = await fetch("/api/portal-clientes", { cache: "no-store", signal: request.signal });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível carregar as aniversariantes."); return; }
      setClients(result.clients);
    } catch (error) {
      if (!signal?.aborted) {
        console.error("Falha ao carregar aniversariantes:", error);
        setError(request.signal.aborted ? "A consulta demorou demais. Verifique a conexão e tente novamente." : "Não foi possível carregar as aniversariantes. Verifique a conexão.");
      }
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setMonth(currentMonth());
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const filtered = clients.filter((client) => client.birthDate && (period === "all" || client.birthDate.slice(5, 7) === month))
    .sort((a, b) => (a.birthDate ?? "").slice(5).localeCompare((b.birthDate ?? "").slice(5)) || a.name.localeCompare(b.name, "pt-BR") || a.code.localeCompare(b.code, "pt-BR", { numeric: true }));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const dateLabel = (date: string | null) => date ? date.split("-").reverse().join("/") : "—";

  function showPeriod(next: "month" | "all") {
    setMonth(currentMonth());
    setPeriod(next);
    setPage(0);
  }

  return <section aria-labelledby="birthdays-title" className="min-w-0 flex-1 p-3 sm:p-5">
    <div className="rounded-xl bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="birthdays-title" className="text-base font-semibold">Clientes / Aniversariantes</h1>
        <button type="button" aria-expanded={filtersVisible} aria-controls="birthday-filters" onClick={() => setFiltersVisible((value) => !value)} className="inline-flex items-center gap-1 text-sm hover:text-[#398dcc]">
          {filtersVisible ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />} {filtersVisible ? "Esconder filtros" : "Mostrar filtros"}
        </button>
      </div>
      <div id="birthday-filters" hidden={!filtersVisible} className="mt-5">
        <label htmlFor="birthday-period" className="mb-1.5 flex items-center gap-1 text-sm font-semibold"><Search className="size-4" /> Buscar por período:</label>
        <div className="flex flex-wrap items-center gap-2">
          <select id="birthday-period" value={period} onChange={(event) => showPeriod(event.target.value === "all" ? "all" : "month")} className="h-10 w-full rounded-lg border border-[#d9dce1] bg-white px-3 text-sm sm:w-72">
            <option value="month">Aniversariantes do mês</option>
            <option value="all">Todos os meses</option>
          </select>
          <button type="button" onClick={() => showPeriod(period)} className="rounded-lg bg-[#398dcc] px-8 py-2.5 text-sm font-semibold text-white hover:bg-[#287bb9]">Buscar</button>
          <button type="button" onClick={() => showPeriod("all")} className={button}>Exibir todos</button>
        </div>
      </div>
      <p className="mb-3 mt-6 text-xs text-[#666]">São exibidas apenas clientes com data de nascimento cadastrada. O mês atual segue o horário de São Paulo.</p>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error} <button type="button" onClick={() => void load()} className="underline">Tentar novamente</button></p>}
      {loading && <p role="status" className="mb-3 text-sm">Carregando aniversariantes...</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-y bg-[#f6f6f6] text-xs uppercase text-[#555]"><tr>{["Nome", "Telefone", "Nascimento", "Ações"].map((title) => <th key={title} scope="col" className="p-3">{title}</th>)}</tr></thead>
          <tbody>{visible.map((client) => <tr key={client.id} className="border-b">
            <td className="p-3">{client.name}</td><td className="p-3">{client.phone || "—"}</td><td className="p-3">{dateLabel(client.birthDate)}</td>
            <td className="p-3"><button type="button" onClick={() => onViewClient(client.code)} className="text-[#398dcc] underline" aria-label={`Ver cadastro de ${client.name}, código ${client.code}`}>Ver cadastro</button></td>
          </tr>)}</tbody>
        </table>
      </div>
      {!loading && !error && !filtered.length && <div className="grid min-h-52 place-content-center gap-3 bg-[#f7f7f7] p-6 text-center">
        <Cake aria-hidden="true" className="mx-auto size-10 text-[#aebbc2]" />
        <p className="text-2xl text-[#444]">Não encontramos =(</p>
        <p className="text-sm text-[#555]">Nenhuma aniversariante encontrada para este período.</p>
      </div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label>Mostrar <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className="rounded border p-1"><option>10</option><option>25</option><option>50</option></select> clientes</label>
        <span>{filtered.length} resultado(s)</span>
        <div className="flex items-center gap-2"><button type="button" className={button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button></div>
      </div>
    </div>
  </section>;
}
