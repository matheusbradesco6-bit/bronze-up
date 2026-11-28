"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { parsePrice } from "./portal-price";
import type { PortalPackage } from "./portal-package";
import type { PortalService } from "./portal-service";

const field = "w-full rounded-lg border border-[#d9dce1] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#11a7c0]";
type FormItem = { key: number; id: string; sessions: string };

export default function PackageForm({ editing, onBack, onSaved }: { editing?: PortalPackage; onBack: () => void; onSaved: (item: PortalPackage) => void }) {
  const [name, setName] = useState(editing?.name ?? "");
  const [price, setPrice] = useState(editing ? (editing.priceCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
  const [items, setItems] = useState<FormItem[]>(editing?.items.map((item, index) => ({ key: index, id: item.id, sessions: String(item.sessions) })) ?? [{ key: 0, id: "", sessions: "1" }]);
  const [services, setServices] = useState<PortalService[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/portal-servicos", { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) { setLoadError(result.error || "Não foi possível carregar os serviços."); return; }
      setServices(result.services);
    } catch (error) {
      if (!signal?.aborted) { console.error("Falha ao carregar serviços para o pacote:", error); setLoadError("Não foi possível carregar os serviços. Verifique a conexão."); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading || loadError) return;
    const cents = parsePrice(price);
    const parsed = items.map((item) => ({ id: item.id, sessions: Number(item.sessions) }));
    if (!name.trim() || cents === null || !Number.isSafeInteger(cents) || cents < 0 || cents > 99999999
      || parsed.some((item) => !item.id || !Number.isInteger(item.sessions) || item.sessions < 1 || item.sessions > 1000)
      || new Set(parsed.map((item) => item.id)).size !== parsed.length) {
      setError("Informe nome, valor e serviços diferentes com 1 a 1000 sessões."); return;
    }
    setError(""); setSaving(true);
    try {
      const response = await fetch("/api/portal-pacotes", {
        method: editing ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(editing ? { id: editing.id } : {}), name: name.trim(), priceCents: cents, items: parsed }),
      });
      const result = await response.json();
      if (!response.ok) { setError(result.error || "Não foi possível salvar o pacote."); return; }
      onSaved(result.package);
    } catch (error) {
      console.error("Falha na comunicação ao salvar pacote:", error);
      setError("Não foi possível confirmar o salvamento. Atualize a listagem antes de tentar novamente.");
    } finally { setSaving(false); }
  }

  const available = [...services, ...(editing?.items.filter((item) => !services.some((service) => service.id === item.id)).map((item) => ({ id: item.id, name: `${item.name} (excluído)`, priceCents: null, durationMinutes: 0 })) ?? [])];
  return <section aria-labelledby="package-form-title" className="overflow-hidden rounded-lg border border-[#e4e4e4]">
    <h2 id="package-form-title" className="bg-[#333] px-4 py-3 text-base font-semibold text-white">{editing ? "Editar pacote" : "Criar pacote"}</h2>
    <form onSubmit={save} className="space-y-5 p-5 sm:p-8">
      <div><label htmlFor="package-name" className="mb-2 block text-sm font-semibold">Nome do pacote*</label><input id="package-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={field} /></div>
      <div><label htmlFor="package-price" className="mb-2 block text-sm font-semibold">Valor do pacote (R$)*</label><input id="package-price" required inputMode="decimal" placeholder="0,00" value={price} onChange={(event) => setPrice(event.target.value)} className={field} /></div>
      <fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold">Serviços e sessões*</legend>
        {loading && <p role="status" className="text-sm">Carregando serviços...</p>}
        {loadError && <p role="alert" className="text-sm text-red-700">{loadError} <button type="button" className="underline" onClick={() => void load()}>Tentar novamente</button></p>}
        {!loading && !loadError && !available.length && <p className="text-sm text-[#666]">Cadastre um serviço antes de criar um pacote.</p>}
        {items.map((item, index) => <div key={item.key} className="flex flex-wrap items-end gap-3">
          <label className="min-w-[180px] flex-1 text-sm">Serviço {index + 1}<select required value={item.id} disabled={loading || !!loadError} onChange={(event) => setItems((current) => current.map((entry) => entry.key === item.key ? { ...entry, id: event.target.value } : entry))} className={`${field} mt-1`}><option value="">Selecione um serviço</option>{available.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
          <label className="w-32 text-sm">Sessões<input required type="number" min="1" max="1000" step="1" value={item.sessions} onChange={(event) => setItems((current) => current.map((entry) => entry.key === item.key ? { ...entry, sessions: event.target.value } : entry))} className={`${field} mt-1`} /></label>
          <button type="button" aria-label={`Remover serviço ${index + 1}`} disabled={items.length === 1} onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))} className="rounded-lg p-2.5 text-[#ef5659] disabled:opacity-40"><Trash2 className="size-4" /></button>
        </div>)}
        <button type="button" disabled={items.length >= 100} onClick={() => setItems((current) => [...current, { key: Math.max(...current.map((item) => item.key)) + 1, id: "", sessions: "1" }])} className="inline-flex items-center gap-1 text-sm font-semibold text-[#398dcc] disabled:opacity-50"><Plus className="size-4" /> Adicionar serviço</button>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-center gap-2 border-t pt-5">
        <button type="button" onClick={onBack} disabled={saving} className="rounded-lg border px-5 py-3 text-sm font-semibold disabled:opacity-50">Voltar</button>
        <button type="submit" disabled={saving || loading || !!loadError || !available.length} className="rounded-lg bg-[#10a9bf] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Salvando..." : "Salvar pacote"}</button>
      </div>
    </form>
  </section>;
}
