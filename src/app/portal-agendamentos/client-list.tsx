"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { ClientAppointment, PortalClient } from "./portal-client";
import { downloadClientCsv } from "./client-csv";
import ClientProfile from "./client-profile";

const field = "h-10 w-full rounded-lg border border-[#d9dce1] bg-white px-3 text-sm outline-none focus:border-[#398dcc]";
const button = "rounded-lg border border-[#dedede] bg-white px-4 py-2 text-sm hover:bg-[#f5f5f5] disabled:opacity-50";
const empty = { name: "", phone: "", email: "", birthDate: null, notes: "" };

export default function ClientList({ initialCode = "", demoClients, demoHistories }: { initialCode?: string; demoClients?: PortalClient[]; demoHistories?: Record<string, ClientAppointment[]> }) {
  const [clients, setClients] = useState<PortalClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState(initialCode);
  const [search, setSearch] = useState(initialCode);
  const [exactCode, setExactCode] = useState(initialCode);
  const [selected, setSelected] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [editing, setEditing] = useState<PortalClient | typeof empty | null>(null);
  const [targetId, setTargetId] = useState("");
  const [profileClient, setProfileClient] = useState<PortalClient | null>(null);
  const isDemo = demoClients !== undefined;

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/portal-clientes", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível carregar as clientes."); return; }
      setClients(result.clients);
    } catch (error) {
      if (!signal?.aborted) { console.error("Falha ao carregar clientes:", error); setError("Não foi possível carregar as clientes. Verifique a conexão."); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, []);

  useEffect(() => {
    if (isDemo) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [isDemo, load]);

  const displayedClients = demoClients ?? clients;
  const filtered = displayedClients.filter((client) => exactCode ? client.code === exactCode : [client.code, client.name, client.phone, client.email].some((value) => value.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editing) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/portal-clientes", {
        method: "id" in editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...("id" in editing ? { id: editing.id } : {}), name: String(data.get("name") ?? "").trim(), phone: String(data.get("phone") ?? "").trim(), email: String(data.get("email") ?? "").trim(), birthDate: String(data.get("birthDate") ?? "") || null, notes: String(data.get("notes") ?? "").trim() }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível salvar."); return; }
      setEditing(null); setNotice("Cadastro salvo."); await load();
    } catch (error) { console.error("Falha ao salvar cliente:", error); setError("Não foi possível confirmar o salvamento. Atualize a listagem."); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!selected.length || selected.length > 100 || busy || !window.confirm(`Excluir ${selected.length} cadastro(s)? Clientes com agendamentos vinculados não podem ser excluídas.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/portal-clientes", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: selected }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível excluir."); return; }
      setSelected([]); setNotice(`${result.deleted} cadastro(s) excluído(s).`); await load();
    } catch (error) { console.error("Falha ao excluir clientes:", error); setError("Não foi possível confirmar a exclusão. Atualize a listagem."); }
    finally { setBusy(false); }
  }

  async function merge() {
    if (selected.length !== 2 || !selected.includes(targetId) || busy) return;
    const sourceId = selected.find((id) => id !== targetId);
    const target = clients.find((client) => client.id === targetId);
    const source = clients.find((client) => client.id === sourceId);
    if (!source || !target || !window.confirm(`Manter ${target.name} (código ${target.code}) e mesclar ${source.name} (código ${source.code})? O código ${source.code} será removido e os agendamentos serão vinculados ao cadastro mantido. Dados preenchidos do cadastro mantido têm prioridade. Esta ação não pode ser desfeita.`)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/portal-clientes/mesclar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetId, sourceId }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível mesclar."); return; }
      setSelected([]); setTargetId(""); setNotice("Cadastros mesclados."); await load();
    } catch (error) { console.error("Falha ao mesclar clientes:", error); setError("Não foi possível confirmar a mesclagem. Atualize a listagem."); }
    finally { setBusy(false); }
  }

  function exportCsv() {
    const rows = [["Código", "Nome", "Telefone", "E-mail", "Nascimento", "Observações"], ...filtered.map((client) => [client.code, client.name, client.phone, client.email, client.birthDate ?? "", client.notes])];
    downloadClientCsv("clientes-bronze-up.csv", rows);
  }

  return <section className="min-w-0 flex-1 p-3 sm:p-5">
    <div className="rounded-xl bg-white p-4 sm:p-6">
      <h1 className="text-base font-semibold">Clientes / Listagem</h1>
      <p className="mt-3 text-sm text-[#72571f]">{isDemo ? "Clientes dos agendamentos simulados nesta aba. Nenhum cadastro real é acessado ou criado." : "Qualquer pessoa com acesso ao portal pode consultar e alterar os cadastros. Agendamentos antigos não foram importados."}</p>
      <form className="mt-5 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); setExactCode(""); setSearch(query.trim()); setSelected([]); setPage(0); }}>
        <label className="min-w-48 flex-1 text-sm font-semibold">Procurar por nome, código, telefone ou e-mail<input value={query} onChange={(event) => setQuery(event.target.value)} className={`${field} mt-1`} /></label>
        <button className="rounded-lg bg-[#398dcc] px-5 py-2.5 text-sm font-semibold text-white">Buscar</button>
        <button type="button" className={button} onClick={() => { setExactCode(""); setQuery(""); setSearch(""); setSelected([]); setPage(0); }}>Limpar</button>
      </form>
      {!isDemo && <div className="my-5 flex flex-wrap gap-2">
        <button type="button" className="rounded-lg bg-[#10a9bf] px-4 py-2 text-sm font-semibold text-white" onClick={() => { setError(""); setEditing(empty); }}>+ Novo cliente</button>
        <button type="button" className="rounded-lg bg-[#ef5659] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={!selected.length || selected.length > 100 || busy || loading} onClick={() => void remove()}>Remover selecionados ({selected.length})</button>
        <button type="button" className={button} disabled={loading || !!error || !filtered.length} onClick={exportCsv}>Salvar em CSV</button>
      </div>}
      {selected.length === 2 && <div className="mb-4 flex flex-wrap items-end gap-2 rounded-lg bg-[#f4f4f4] p-3">
        <label className="min-w-48 text-sm font-semibold">Cadastro a manter<select value={targetId} onChange={(event) => setTargetId(event.target.value)} className={`${field} mt-1`}><option value="">Selecione</option>{clients.filter((client) => selected.includes(client.id)).map((client) => <option key={client.id} value={client.id}>{client.code} — {client.name}</option>)}</select></label>
        <button type="button" disabled={!selected.includes(targetId) || busy} className={button} onClick={() => void merge()}>Mesclar duplicados</button>
      </div>}
      {error && <p role="alert" className="my-3 text-sm text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Atualizar listagem</button></p>}
      {notice && <p role="status" className="my-3 text-sm text-green-700">{notice}</p>}
      {!isDemo && loading && <p role="status" className="text-sm">Carregando clientes...</p>}
      {!isDemo && <p className="mb-3 text-xs text-[#666]">Selecione dois cadastros para mesclar. Pagamentos, visitas e faltas ainda não são registrados.</p>}
      <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm">
        <thead className="border-y bg-[#f6f6f6] text-xs uppercase text-[#555]"><tr>{!isDemo && <th className="p-3">Selecionar</th>}{["Código", "Nome", "Telefone", "Nascimento", "Pagamentos", "Visitas", "Última visita", "Observações", ...(!isDemo ? ["Ações"] : [])].map((title) => <th key={title} className="p-3">{title}</th>)}</tr></thead>
        <tbody>{visible.map((client) => <tr key={client.id} className="border-b">{!isDemo && <td className="p-3"><input type="checkbox" aria-label={`Selecionar ${client.name}, código ${client.code}`} checked={selected.includes(client.id)} onChange={(event) => { setSelected((current) => event.target.checked ? [...current, client.id] : current.filter((id) => id !== client.id)); setTargetId(""); }} /></td>}<td className="p-3">{client.code}</td><td className="p-3">{client.name}</td><td className="p-3">{client.phone || "—"}</td><td className="p-3">{client.birthDate ? client.birthDate.split("-").reverse().join("/") : "—"}</td>{[0, 1, 2].map((item) => <td key={item} className="p-3" title="Indisponível">—</td>)}<td className="p-3"><button type="button" aria-label={`Ver ficha da cliente ${client.name}, código ${client.code}`} className="text-[#398dcc] underline" onClick={() => setProfileClient(client)}>Ver ficha da cliente</button></td>{!isDemo && <td className="p-3"><button type="button" className="text-[#398dcc] underline" onClick={() => { setError(""); setEditing(client); }}>Editar</button></td>}</tr>)}</tbody>
      </table></div>
      {(isDemo || !loading) && !filtered.length && <p className="py-5 text-center text-sm text-[#666]">Nenhuma cliente encontrada.</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"><label>Por página: <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }} className="rounded border p-1"><option>10</option><option>25</option><option>50</option></select></label><span>{filtered.length} resultado(s)</span><div className="flex items-center gap-2"><button type="button" className={button} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</button><span>{currentPage + 1} / {lastPage + 1}</span><button type="button" className={button} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Próxima</button></div></div>
    </div>
    {profileClient && <ClientProfile key={profileClient.id} client={profileClient} demoAppointments={isDemo ? demoHistories?.[profileClient.id] ?? [] : undefined} onClose={() => setProfileClient(null)} />}
    {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="client-form-title">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6">
        <h2 id="client-form-title" className="mb-4 text-lg font-semibold">{"id" in editing ? `Editar cliente ${editing.code}` : "Novo cliente"}</h2>
        <div className="grid gap-3">
          <label className="text-sm font-semibold">Nome *<input name="name" required maxLength={120} defaultValue={editing.name} className={`${field} mt-1`} /></label>
          <label className="text-sm font-semibold">Telefone<input name="phone" type="tel" maxLength={40} defaultValue={editing.phone} className={`${field} mt-1`} /></label>
          <label className="text-sm font-semibold">E-mail<input name="email" type="email" maxLength={254} defaultValue={editing.email} className={`${field} mt-1`} /></label>
          <label className="text-sm font-semibold">Data de nascimento<input name="birthDate" type="date" defaultValue={editing.birthDate ?? ""} className={`${field} mt-1`} /></label>
          <label className="text-sm font-semibold">Observações<textarea name="notes" maxLength={2000} defaultValue={editing.notes} className={`${field} mt-1 h-20 py-2`} /></label>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={busy} className={button} onClick={() => setEditing(null)}>Cancelar</button><button disabled={busy} className="rounded-lg bg-[#10a9bf] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Salvando..." : "Salvar"}</button></div>
      </form>
    </div>}
  </section>;
}
