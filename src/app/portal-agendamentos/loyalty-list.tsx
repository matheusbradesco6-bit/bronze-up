"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Search, Trophy } from "lucide-react";
import LoyaltyPodium from "./loyalty-podium";

type LoyaltyClient = { id: string; code: string; name: string; days: number; points: number };

export default function LoyaltyList({ onViewClient }: { onViewClient: (code: string) => void }) {
  const [clients, setClients] = useState<LoyaltyClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [showPodium, setShowPodium] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    const timeout = window.setTimeout(cancel, 15000);
    try {
      const response = await fetch("/api/portal-clientes/fidelidade", { cache: "no-store", signal: controller.signal });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível carregar o ranking.");
        return;
      }
      setClients(result.clients);
    } catch (error) {
      if (!signal?.aborted) {
        console.error("Falha ao carregar fidelidade:", error);
        setError(controller.signal.aborted ? "A consulta demorou demais. Tente novamente." : "Não foi possível carregar o ranking. Verifique a conexão.");
      }
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const ranked = clients.map((client, index) => ({ ...client, position: index + 1 }));
  const filtered = ranked.filter((client) => client.name.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")));
  const number = (value: number) => value.toLocaleString("pt-BR");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearch(query.trim());
  }

  return (
    <section aria-labelledby="loyalty-title" className="min-w-0 flex-1 p-3 sm:p-5">
      <div className="rounded-xl bg-white p-4 sm:p-6">
        <h1 id="loyalty-title" className="text-base font-semibold">Clientes / Fidelidade</h1>
        <p className="mt-4 text-sm text-[#66574b]">Cada dia com agendamento finalizado vale 100 pontos, independentemente da quantidade de horários ou serviços no mesmo dia.</p>
        <p className="mt-1 text-xs text-[#666]">Ranking de todo o histórico, com todos os serviços, no horário de São Paulo. Agendamentos são uma estimativa de visitas: a presença não é confirmada. Agendamentos sem vínculo com uma cliente não são contados. Em caso de empate, a ordem é pelo nome.</p>

        <button type="button" onClick={() => setShowPodium(true)} aria-expanded={showPodium} className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#704a1c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#563811]"><Trophy className="size-4" /> Pódio</button>
        {showPodium && <LoyaltyPodium onClose={() => setShowPodium(false)} />}

        <form onSubmit={submit} className="mt-5 flex flex-wrap items-end gap-3">
          <label className="flex min-w-[180px] flex-col gap-1 text-sm font-semibold">
            Procurar por nome
            <input value={query} onChange={(event) => setQuery(event.target.value)} className="h-10 rounded-lg border border-[#d9dce1] px-3 font-normal" />
          </label>
          <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#398dcc] px-4 text-sm font-semibold text-white hover:bg-[#287bb8]"><Search className="size-4" /> Buscar</button>
          <button type="button" onClick={() => { setQuery(""); setSearch(""); }} className="h-10 rounded-lg border border-[#dedede] px-4 text-sm hover:bg-[#f5f5f5]">Exibir todas</button>
        </form>

        {loading && <p role="status" className="mt-5 text-sm">Carregando ranking...</p>}
        {error && <p role="alert" className="mt-5 text-sm text-red-700">{error} <button type="button" onClick={() => void load()} className="underline">Tentar novamente</button></p>}
        {!loading && !error && <>
          <div className="mt-8">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-[#674717]"><Trophy className="size-5" /> Pódio de fidelidade</h2>
            <p className="mt-1 text-xs text-[#666]">As três primeiras clientes de todo o histórico.</p>
            <div className="mt-4 grid items-end gap-3 sm:grid-cols-3">
              {[0, 1, 2].map((index) => {
                const client = ranked[index];
                const colors = ["border-[#d7a93d] bg-[#fff7dd]", "border-[#b9b9b9] bg-[#f7f7f7]", "border-[#c68a5c] bg-[#fff1e8]"];
                return <div key={index} className={`flex min-h-32 flex-col items-center justify-center rounded-xl border p-4 text-center ${colors[index]} ${index === 0 ? "sm:order-2 sm:min-h-40" : index === 1 ? "sm:order-1" : "sm:order-3"}`}>
                  <span className="text-xl font-bold text-[#674717]">{index + 1}º lugar</span>
                  {client ? <><span className="mt-2 break-words font-semibold">{client.name}</span><span className="mt-1 text-sm">{number(client.points)} pontos · {number(client.days)} {client.days === 1 ? "dia" : "dias"}</span></> : <span className="mt-2 text-sm text-[#777]">Sem cliente nesta posição</span>}
                </div>;
              })}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">Ranking de clientes</h2><p className="text-sm text-[#666]">{number(filtered.length)} de {number(clients.length)} cliente(s)</p></div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-[#dedede]"><tr><th scope="col" className="px-3 py-3">Posição</th><th scope="col" className="px-3 py-3">Cliente</th><th scope="col" className="px-3 py-3">Dias</th><th scope="col" className="px-3 py-3">Pontos</th><th scope="col" className="px-3 py-3">Ações</th></tr></thead>
              <tbody>
                {filtered.map((client) => <tr key={client.id} className="border-b border-[#ededed]"><td className="px-3 py-3">{client.position}º</td><td className="px-3 py-3">{client.name}</td><td className="px-3 py-3">{number(client.days)}</td><td className="px-3 py-3 font-semibold">{number(client.points)}</td><td className="px-3 py-3"><button type="button" onClick={() => onViewClient(client.code)} className="text-[#2672a8] underline">Ver cadastro</button></td></tr>)}
              </tbody>
            </table>
            {!filtered.length && <p className="py-10 text-center text-sm text-[#666]">{clients.length ? "Nenhuma cliente encontrada para essa busca." : "Ainda não há agendamentos finalizados vinculados a clientes."}</p>}
          </div>
        </>}
      </div>
    </section>
  );
}
