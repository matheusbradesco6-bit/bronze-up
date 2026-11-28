"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { ChevronDown, ChevronUp, Download, Mail, MessageCircle, Search, UserRoundX } from "lucide-react";
import "./appointment-print.css";

type AbsentClient = { id: string; code: string; name: string; phone: string; email: string; visits: number; lastVisit: string };
const button = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm text-[#333] hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50";
const field = "h-10 rounded-lg border border-[#d9dce1] bg-white px-3 text-sm";
const dateLabel = (date: string) => date.split("-").reverse().join("/");

function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return "";
}

export default function AbsentClients({ onViewClient }: { onViewClient: (code: string) => void }) {
  const [clients, setClients] = useState<AbsentClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(true);
  const [query, setQuery] = useState("");
  const [months, setMonths] = useState("2");
  const [visits, setVisits] = useState("5");
  const [filters, setFilters] = useState({ query: "", months: 2, visits: 5 });
  const [selected, setSelected] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    const timeout = window.setTimeout(cancel, 15000);
    try {
      const response = await fetch(`/api/portal-clientes/sumidos?months=${filters.months}&visits=${filters.visits}`, { cache: "no-store", signal: controller.signal });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível carregar as clientes."); return; }
      setClients(result.clients);
    } catch (error) {
      if (!signal?.aborted) {
        console.error("Falha ao carregar clientes sumidas:", error);
        setError(controller.signal.aborted ? "A consulta demorou demais. Tente novamente." : "Não foi possível carregar as clientes. Verifique a conexão.");
      }
    } finally {
      window.clearTimeout(timeout); signal?.removeEventListener("abort", cancel);
      if (!signal?.aborted) setLoading(false);
    }
  }, [filters.months, filters.visits]);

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

  const filtered = clients.filter((client) => client.name.toLocaleLowerCase("pt-BR").includes(filters.query.toLocaleLowerCase("pt-BR")));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const chosen = filtered.find((client) => client.id === selected);
  const phone = chosen ? whatsappNumber(chosen.phone) : "";

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const count = Number(visits);
    if (!Number.isInteger(count) || count < 1 || count > 10000) { setError("Informe de 1 a 10.000 visitas."); return; }
    setError(""); setSelected(""); setPage(0);
    setFilters({ query: query.trim(), months: Number(months), visits: count });
  }
  function showAll() {
    setQuery(""); setMonths("0"); setVisits("1"); setError(""); setSelected(""); setPage(0);
    setFilters({ query: "", months: 0, visits: 1 });
  }
  function print() {
    setPrintError("");
    try { flushSync(() => setPrinting(true)); window.print(); }
    catch (error) { console.error("Falha ao imprimir clientes sumidas:", error); setPrinting(false); setPrintError("Não foi possível abrir a impressão."); }
  }

  return <section aria-labelledby="absent-title" className="min-w-0 flex-1 p-3 sm:p-5"><div className="rounded-xl bg-white p-4 sm:p-6">
    <div className="flex flex-wrap justify-between gap-3"><h1 id="absent-title" className="text-base font-semibold">Clientes / Sumidos (Ausentes)</h1><button type="button" aria-expanded={showFilters} aria-controls="absent-filters" onClick={() => setShowFilters((value) => !value)} className="inline-flex items-center gap-1 text-sm">{showFilters ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}{showFilters ? "Esconder filtros" : "Mostrar filtros"}</button></div>
    <form id="absent-filters" hidden={!showFilters} onSubmit={search} className="mt-5 flex flex-wrap items-end gap-3">
      <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-sm font-semibold"><span className="flex items-center gap-1"><Search className="size-4" /> Procurar por nome</span><input value={query} onChange={(event) => setQuery(event.target.value)} className={field} /></label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Último atendimento há<select value={months} onChange={(event) => setMonths(event.target.value)} className={field}><option value="0">Qualquer período</option>{[1, 2, 3, 6, 12, 24].map((value) => <option key={value} value={value}>{value} {value === 1 ? "mês" : "meses"} ou mais</option>)}</select></label>
      <label className="flex flex-col gap-1 text-sm font-semibold">Pelo menos<input type="number" min="1" max="10000" required value={visits} onChange={(event) => setVisits(event.target.value)} className={`${field} w-32`} /></label>
      <span className="pb-2 text-sm">visitas</span><button type="submit" className="rounded-lg bg-[#398dcc] px-5 py-2.5 text-sm font-semibold text-white">Buscar</button><button type="button" onClick={showAll} className={button}>Exibir todos</button>
    </form>
    <p className="mt-5 text-xs text-[#666]">Visitas são estimadas pelos agendamentos passados vinculados à cliente, não por presença confirmada. Clientes com horário futuro ou em andamento não aparecem. Horários seguem São Paulo.</p>
    <div className="my-5 flex flex-wrap gap-2">
      <button type="button" disabled={loading || !!error || !filtered.length} onClick={print} className={`${button} inline-flex items-center gap-2`}><Download className="size-4" /> Salvar em PDF</button>
      {chosen?.email ? <a href={`mailto:${encodeURIComponent(chosen.email)}`} className={`${button} inline-flex items-center gap-2`}><Mail className="size-4" /> Enviar Email</a> : <button type="button" disabled className={`${button} inline-flex items-center gap-2`}><Mail className="size-4" /> Enviar Email</button>}
      {phone ? <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className={`${button} inline-flex items-center gap-2`}><MessageCircle className="size-4" /> Enviar Mensagem</a> : <button type="button" disabled className={`${button} inline-flex items-center gap-2`}><MessageCircle className="size-4" /> Enviar Mensagem</button>}
    </div>
    <p className="mb-3 text-xs text-[#666]">Selecione uma cliente para contato individual. E-mail e telefone válido são necessários para os respectivos botões.</p>
    {printError && <p role="alert" className="mb-3 text-sm text-red-700">{printError}</p>}
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error} <button type="button" onClick={() => void load()} className="underline">Tentar novamente</button></p>}
    {loading && <p role="status" className="mb-3 text-sm">Carregando clientes...</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-y bg-[#f6f6f6] text-xs uppercase text-[#555]"><tr><th className="p-3">Selecionar</th>{["Código", "Nome", "Telefone", "Último agendamento", "Agendamentos passados", "Ações"].map((heading) => <th key={heading} scope="col" className="p-3">{heading}</th>)}</tr></thead>
      <tbody>{!loading && !error && visible.map((client) => <tr key={client.id} className="border-b"><td className="p-3"><input type="radio" name="absent-client" aria-label={`Selecionar ${client.name}, código ${client.code}`} checked={selected === client.id} onChange={() => setSelected(client.id)} /></td><td className="p-3">{client.code}</td><td className="p-3">{client.name}</td><td className="p-3">{client.phone || "—"}</td><td className="p-3">{dateLabel(client.lastVisit)}</td><td className="p-3">{client.visits}</td><td className="p-3"><button type="button" onClick={() => onViewClient(client.code)} className="text-[#398dcc] underline" aria-label={`Ver cadastro de ${client.name}, código ${client.code}`}>Ver cadastro</button></td></tr>)}</tbody>
    </table></div>
    {!loading && !error && !filtered.length && <div className="grid min-h-52 place-content-center gap-3 bg-[#f7f7f7] p-6 text-center"><UserRoundX aria-hidden="true" className="mx-auto size-10 text-[#aebbc2]" /><p className="text-xl">Não encontramos clientes</p><p className="text-sm">Ajuste os filtros ou selecione Exibir todos.</p></div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><label>Mostrar <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className="rounded border p-1"><option>10</option><option>25</option><option>50</option></select> clientes</label><span>{filtered.length} resultado(s)</span><div className="flex items-center gap-2"><button type="button" className={button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button></div></div>
  </div>{printing && createPortal(<div className="portal-print-report"><h1>Bronze Up — Clientes sumidas</h1><p>Agendamentos passados, não presença confirmada. Clientes com horário futuro ou em andamento são excluídas.</p><p>Período: {filters.months} mês(es) ou mais. Mínimo: {filters.visits} agendamento(s). {filters.query && `Nome: ${filters.query}.`} Resultados: {filtered.length}</p><table><thead><tr><th>Código</th><th>Nome</th><th>Telefone</th><th>Último agendamento</th><th>Agendamentos passados</th></tr></thead><tbody>{filtered.map((client) => <tr key={client.id}><td>{client.code}</td><td>{client.name}</td><td>{client.phone || "—"}</td><td>{dateLabel(client.lastVisit)}</td><td>{client.visits}</td></tr>)}</tbody></table></div>, document.body)}</section>;
}
