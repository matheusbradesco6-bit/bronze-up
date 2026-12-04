"use client";

import { useEffect, useState } from "react";
import { lastCompletedAppointment, matchesClientSearch, validClientFields, type ClientAppointment, type PortalClient } from "./portal-client";

type DemoProfile = { client: PortalClient; appointments: ClientAppointment[] };

export default function ClientLookup({ query, selected, demoProfiles, includeScheduled = false, onSelect, onClear }: {
  query: string;
  selected: PortalClient | null;
  demoProfiles?: DemoProfile[];
  includeScheduled?: boolean;
  onSelect: (client: PortalClient) => void;
  onClear: () => void;
}) {
  const [results, setResults] = useState<PortalClient[]>([]);
  const [resultsQuery, setResultsQuery] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<{ clientId: string; appointment: ClientAppointment | null } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  useEffect(() => {
    const text = query.trim().toLocaleLowerCase("pt-BR");
    const digits = query.replace(/\D/g, "");
    if (selected || (text.length < 2 && digits.length < 3)) {
      setResults([]);
      setLoading(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        let clients: PortalClient[];
        if (demoProfiles) {
          clients = demoProfiles.filter((entry) =>
            matchesClientSearch(entry.client, query) && (includeScheduled || lastCompletedAppointment(entry.appointments, new Date()) !== null))
            .map((entry) => entry.client).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
          setHasMore(clients.length > 50);
          clients = clients.slice(0, 50);
        } else {
          const response = await fetch(`/api/portal-clientes/sugestoes?q=${encodeURIComponent(query.trim())}${includeScheduled ? "&pacotes=1" : ""}`, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Não foi possível buscar clientes.");
          if (typeof result.hasMore !== "boolean" || !Array.isArray(result.clients) || !result.clients.every((item: unknown) =>
            validClientFields(item) && "id" in item && typeof item.id === "string" && "code" in item && typeof item.code === "string"
            && (!("legacyAppointmentId" in item) || typeof item.legacyAppointmentId === "string")
            && (!("lastVisitDate" in item) || typeof item.lastVisitDate === "string"))) {
            throw new Error("Resposta inválida ao buscar clientes.");
          }
          clients = result.clients;
          if (!controller.signal.aborted) setHasMore(result.hasMore);
        }
        if (!controller.signal.aborted) {
          setResults(clients);
          setResultsQuery(query);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Falha ao buscar clientes:", error);
          setResults([]);
          setError("Não foi possível buscar clientes. Verifique a conexão e tente novamente.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, selected, demoProfiles, includeScheduled]);

  useEffect(() => {
    setHistory(null);
    setHistoryError("");
    if (!selected) {
      setHistoryLoading(false);
      return;
    }
    const controller = new AbortController();
    const selectedId = selected.id;
    const legacyAppointmentId = selected.legacyAppointmentId;
    setHistoryLoading(true);
    async function loadHistory() {
      try {
        let appointments: ClientAppointment[];
        if (demoProfiles) {
          const profile = demoProfiles.find((entry) => entry.client.id === selectedId);
          if (!profile) throw new Error("Cliente simulada não encontrada.");
          appointments = profile.appointments;
        } else {
          const url = legacyAppointmentId
            ? `/api/portal-agendamentos?id=${encodeURIComponent(legacyAppointmentId)}`
            : `/api/portal-clientes/ficha?id=${encodeURIComponent(selectedId)}`;
          const response = await fetch(url, { cache: "no-store", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Não foi possível consultar o último atendimento.");
          if (legacyAppointmentId) {
            if (!result.appointment) throw new Error("Resposta inválida ao consultar o histórico.");
            appointments = [result.appointment];
          } else {
            if (!Array.isArray(result.appointments)) throw new Error("Resposta inválida ao consultar o histórico.");
            appointments = result.appointments;
          }
        }
        const last = lastCompletedAppointment(appointments, new Date());
        if (!controller.signal.aborted) setHistory({ clientId: selectedId, appointment: last });
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Falha ao consultar histórico da cliente:", error);
          setHistoryError("Não foi possível consultar o último atendimento. Confira a ficha da cliente.");
        }
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    }
    void loadHistory();
    return () => controller.abort();
  }, [selected, demoProfiles]);

  return <div className="relative sm:col-start-2">
    {loading && <p role="status" className="text-xs text-[#685747]">Buscando clientes...</p>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    {!selected && resultsQuery === query && results.length > 0 && <div className="absolute left-0 right-0 top-0 z-20 max-h-52 overflow-y-auto rounded-lg border border-[#d9dce1] bg-white shadow-lg" aria-label="Sugestões de clientes">
      {results.map((client) => <button key={client.id} type="button" onClick={() => onSelect(client)} className="block w-full border-b px-3 py-2 text-left text-sm hover:bg-[#e6f8fa] focus-visible:bg-[#e6f8fa]">
        <span className="font-semibold">{client.name}</span> <span className="text-xs text-[#685747]">· {client.phone || "sem telefone"} · {client.legacyAppointmentId ? `atendimento antigo em ${client.lastVisitDate?.split("-").reverse().join("/")}` : `código ${client.code}`}</span>
      </button>)}
      {hasMore && <p className="px-3 py-2 text-xs text-[#685747]">Mostrando 50 clientes. Digite mais do nome ou telefone para refinar.</p>}
    </div>}
    {!selected && !loading && !error && query.trim().length >= 2 && resultsQuery === query && results.length === 0 && <p role="status" className="text-xs text-[#685747]">Nenhuma cliente encontrada.</p>}
    {selected && <div role="status" className="rounded-lg border border-[#a8d7dc] bg-[#f0fafb] p-3 text-sm text-[#24545b]">
      <p className="font-semibold">Cliente selecionada: {selected.name}</p>
      <button type="button" onClick={onClear} className="text-xs underline">Trocar cliente</button>
      {historyLoading || (!historyError && history?.clientId !== selected.id) ? <p>Consultando último atendimento...</p> : historyError ? <p className="text-red-700">{historyError}</p> : history?.appointment ? <>
        <p>Último atendimento: {history.appointment.date.split("-").reverse().join("/")} às {history.appointment.time}</p>
        <p>Serviço: {history.appointment.services.map((service) => service.name).join(", ") || "Não informado"}</p>
        <p>Banho de lua: {history.appointment.moonBath === null ? "Não informado" : history.appointment.moonBath ? "Sim" : "Não"}</p>
        <p className="text-xs">Escolha o serviço e banho de lua para o novo atendimento.</p>
      </> : <p>Nenhum atendimento anterior concluído encontrado.</p>}
    </div>}
  </div>;
}
