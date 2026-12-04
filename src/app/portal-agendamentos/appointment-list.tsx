"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { ChevronDown, ChevronUp, Download, Search, Trash2 } from "lucide-react";
import { appointmentCustomerNames, appointmentDepositText, endTime, type PortalAppointment } from "./portal-appointment";
import { packageSessionText } from "./portal-package-session";
import "./appointment-print.css";

const fieldClass = "h-10 w-full rounded-lg border border-[#d9dce1] bg-white px-3 text-sm text-[#333] outline-none focus:border-[#398dcc]";
const buttonClass = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm text-[#333] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50";

export default function AppointmentList({ appointments, loading, loadError, onRetry, onEdit }: { appointments: PortalAppointment[]; loading: boolean; loadError: string; onRetry: () => void; onEdit: (id: string) => void }) {
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [query, setQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState("");
  const [pageSize, setPageSize] = useState("10");
  const [page, setPage] = useState(0);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [notice, setNotice] = useState("");
  const [filters, setFilters] = useState({ query: "", startDate: "", endDate: "" });
  const filtered = appointments.filter((appointment) =>
    appointmentCustomerNames(appointment).toLocaleLowerCase("pt-BR").includes(filters.query.toLocaleLowerCase("pt-BR"))
    && (!filters.startDate || appointment.date >= filters.startDate)
    && (!filters.endDate || appointment.date <= filters.endDate));
  const lastPage = Math.max(0, Math.ceil(filtered.length / Number(pageSize)) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * Number(pageSize), (currentPage + 1) * Number(pageSize));

  async function remove() {
    if (!selected.length || removing || !window.confirm(`Excluir ${selected.length} agendamento(s) selecionado(s)? Esta ação não pode ser desfeita.`)) return;
    setRemoving(true);
    setRemoveError("");
    setNotice("");
    try {
      const response = await fetch("/api/portal-agendamentos", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selected }) });
      const result = await response.json();
      if (!response.ok) { setRemoveError(result.error || "Não foi possível excluir os agendamentos."); return; }
      setSelected([]);
      setNotice(`${result.deleted} agendamento(s) excluído(s).`);
      onRetry();
    } catch (error) {
      console.error("Falha na comunicação ao excluir agendamentos:", error);
      setRemoveError("Não foi possível confirmar a exclusão. Atualize a listagem.");
    } finally { setRemoving(false); }
  }

  useEffect(() => {
    const cleanup = () => setPrinting(false);
    window.addEventListener("afterprint", cleanup);
    return () => window.removeEventListener("afterprint", cleanup);
  }, []);

  function printAppointments() {
    setPrintError("");
    try {
      flushSync(() => setPrinting(true));
      window.print();
    } catch (error) {
      console.error("Falha ao abrir impressão dos agendamentos:", error);
      setPrinting(false);
      setPrintError("Não foi possível abrir a impressão. Tente novamente.");
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      setError("A data de início deve ser anterior ou igual à data de fim.");
      return;
    }
    setError("");
    setFilters({ query: query.trim(), startDate, endDate });
    setSelected([]);
    setPage(0);
  }

  function clear() {
    setQuery("");
    setStartDate("");
    setEndDate("");
    setError("");
    setFilters({ query: "", startDate: "", endDate: "" });
    setSelected([]);
    setPage(0);
  }

  return (
    <section aria-labelledby="appointment-list-title" className="min-w-0 flex-1 p-3 sm:p-5">
      <div className="rounded-xl bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="appointment-list-title" className="text-base font-semibold">Agenda / Agendamentos</h1>
          <button type="button" aria-expanded={filtersVisible} aria-controls="appointment-filters" onClick={() => setFiltersVisible((visible) => !visible)} className="inline-flex items-center gap-1 text-sm hover:text-[#398dcc]">
            {filtersVisible ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            {filtersVisible ? "Esconder filtros" : "Mostrar filtros"}
          </button>
        </div>
        <p role="note" className="mt-4 rounded-lg border border-[#ead4a6] bg-[#fff9eb] px-4 py-3 text-sm text-[#72571f]">
          A listagem mostra apenas agendamentos criados neste portal. Qualquer pessoa com acesso pode editar ou excluir agendamentos. Histórico ainda não está disponível.
        </p>
        {loadError && <p role="alert" className="mt-3 text-sm text-red-700">{loadError} <button type="button" onClick={onRetry} className="underline">Tentar novamente</button></p>}
        <form id="appointment-filters" hidden={!filtersVisible} onSubmit={search} className="mt-5">
          <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(230px,2fr)_minmax(145px,1fr)_minmax(145px,1fr)_minmax(140px,1fr)_auto]">
            <div>
              <label htmlFor="list-query" className="mb-1.5 flex items-center gap-1 text-sm font-semibold"><Search className="size-4" /> Procurar por:</label>
              <div className="flex">
                <input id="list-query" value={query} onChange={(event) => setQuery(event.target.value)} className={`${fieldClass} min-w-0 rounded-r-none`} />
                <span className="flex shrink-0 items-center rounded-r-lg bg-[#398dcc] px-3 text-xs font-semibold text-white">Cliente</span>
              </div>
            </div>
            <div>
              <label htmlFor="list-start" className="mb-1.5 block text-sm font-semibold">Data Início</label>
              <input id="list-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="list-end" className="mb-1.5 block text-sm font-semibold">Data Fim</label>
              <input id="list-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className={fieldClass} />
            </div>
            <div>
              <label htmlFor="list-status" className="mb-1.5 block text-sm font-semibold">Situação</label>
              <select id="list-status" defaultValue="all" className={fieldClass}>
                <option value="all">Todos</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="rounded-lg bg-[#398dcc] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#287bb9]">Buscar</button>
              <button type="button" onClick={clear} className={buttonClass}>Limpar</button>
            </div>
          </div>
          {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        </form>

        <div className="my-6 flex flex-wrap gap-2">
          <button type="button" disabled={!selected.length || selected.length > 100 || removing || loading || !!loadError} onClick={remove} className="inline-flex items-center gap-2 rounded-lg bg-[#ef5659] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"><Trash2 className="size-4" /> Remover selecionados ({selected.length})</button>
          <button type="button" disabled={loading || !!loadError || filtered.length === 0} onClick={printAppointments} className={`${buttonClass} inline-flex items-center gap-2`}><Download className="size-4" /> Salvar em PDF</button>
        </div>
        {printError && <p role="alert" className="mb-4 text-sm text-red-700">{printError}</p>}
        {removeError && <p role="alert" className="mb-4 text-sm text-red-700">{removeError}</p>}
        {selected.length > 100 && <p role="alert" className="mb-4 text-sm text-red-700">Selecione no máximo 100 agendamentos para remover.</p>}
        {notice && <p role="status" className="mb-4 text-sm text-[#72571f]">{notice}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead className="border-y border-[#dedede]">
              <tr>
                <th scope="col" className="px-3 py-4"><input type="checkbox" aria-label="Selecionar agendamentos desta página" disabled={!visible.length || loading || !!loadError || removing} checked={visible.length > 0 && visible.every((item) => selected.includes(item.id))} onChange={(event) => setSelected((current) => event.target.checked ? [...new Set([...current, ...visible.map((item) => item.id)])] : current.filter((id) => !visible.some((item) => item.id === id)))} /></th>
                {["Agendamento", "Cliente", "Serviços", "Data", "Horário", "Banho de lua", "Observações", "Histórico", "Ações"].map((heading) => <th key={heading} scope="col" className="px-3 py-4 font-semibold">{heading}</th>)}
              </tr>
            </thead>
            <tbody>
              {visible.map((appointment) => (
                <tr key={appointment.id} className="border-b border-[#dedede]">
                  <td className="px-3 py-4"><input type="checkbox" disabled={loading || !!loadError || removing} aria-label={`Selecionar agendamento de ${appointment.customerName} em ${appointment.date} às ${appointment.time}`} checked={selected.includes(appointment.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, appointment.id] : current.filter((id) => id !== appointment.id))} /></td>
                  <td className="px-3 py-4">Agendado</td>
                  <td className="px-3 py-4">{appointmentCustomerNames(appointment)}{appointment.depositCents != null && <span className="mt-1 block text-xs text-[#72571f]">{appointmentDepositText(appointment.depositCents)}.</span>}</td>
                  <td className="px-3 py-4">{appointment.services.map((service) => service.name).join(", ")}{appointment.packageSession && <span className="mt-1 block text-xs text-[#72571f]">{packageSessionText(appointment.packageSession)}</span>}</td>
                  <td className="px-3 py-4">{appointment.date.split("-").reverse().join("/")}</td>
                  <td className="px-3 py-4">{appointment.time} – {endTime(appointment.time, appointment.durationMinutes)}</td>
                  <td className="px-3 py-4">{appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}</td>
                  <td className="px-3 py-4 text-[#777]">Indisponível</td>
                  <td className="px-3 py-4"><button type="button" disabled={loading || !!loadError || removing} onClick={() => onEdit(appointment.id)} className={`${buttonClass} text-[#287bb9]`}>Editar</button></td>
                </tr>
              ))}
              {visible.length === 0 && <tr><td colSpan={10} className="border-b border-[#dedede] bg-[#f6f6f6] px-4 py-16 text-center text-[#666]">{loading ? "Carregando agendamentos..." : loadError ? "Não foi possível carregar a listagem." : "Nenhum agendamento encontrado."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-sm text-[#555]">
          <label className="flex items-center gap-1">Mostrar
            <select value={pageSize} onChange={(event) => { setPageSize(event.target.value); setPage(0); }} className="rounded-lg border border-[#d9dce1] bg-white px-3 py-2">
              {["10", "25", "50", "100"].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            agendamentos
          </label>
          <div className="flex gap-3">
            <button type="button" disabled={currentPage === 0} onClick={() => setPage(0)} className="px-1 disabled:text-[#999]">Primeira</button>
            <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="px-1 disabled:text-[#999]">Anterior</button>
            <span>Página {currentPage + 1} de {lastPage + 1}</span>
            <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)} className="px-1 disabled:text-[#999]">Próxima</button>
            <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(lastPage)} className="px-1 disabled:text-[#999]">Última</button>
          </div>
        </div>
      </div>
      {printing && createPortal(
        <div className="portal-print-report">
          <h1>Bronze Up — Agendamentos</h1>
          <p>Resultados: {filtered.length}</p>
          {(filters.query || filters.startDate || filters.endDate) && <p>
            Filtros: {filters.query && `Cliente: ${filters.query}. `}{filters.startDate && `De: ${filters.startDate.split("-").reverse().join("/")}. `}{filters.endDate && `Até: ${filters.endDate.split("-").reverse().join("/")}.`}
          </p>}
          <table>
            <thead><tr><th>Agendamento</th><th>Cliente</th><th>Serviços</th><th>Data</th><th>Horário</th><th>Banho de lua</th><th>Observações</th></tr></thead>
            <tbody>{filtered.map((appointment) => (
              <tr key={appointment.id}>
                <td>Agendado</td><td>{appointmentCustomerNames(appointment)}{appointment.depositCents != null && <span> · {appointmentDepositText(appointment.depositCents)}</span>}</td><td>{appointment.services.map((service) => service.name).join(", ")}</td>
                <td>{appointment.date.split("-").reverse().join("/")}</td><td>{appointment.time} – {endTime(appointment.time, appointment.durationMinutes)}</td>
                <td>{appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>,
        document.body,
      )}
    </section>
  );
}
