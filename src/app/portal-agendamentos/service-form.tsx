"use client";

import { useState, type FormEvent } from "react";
import type { PortalService } from "./portal-service";
import { parsePrice } from "./portal-price";

const fieldClass = "w-full rounded-lg border border-[#d9dce1] bg-white px-3 py-2.5 text-sm text-[#333] outline-none focus:border-[#11a7c0]";

export default function ServiceForm({ onBack, onSaved, editing }: { onBack: () => void; onSaved: (service: PortalService) => void; editing?: PortalService }) {
  const [name, setName] = useState(editing?.name ?? "");
  const [price, setPrice] = useState(editing?.priceCents == null ? "" : (editing.priceCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const [hours, setHours] = useState(editing ? String(Math.floor(editing.durationMinutes / 60)) : "1");
  const [minutes, setMinutes] = useState(editing ? String(editing.durationMinutes % 60) : "0");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function saveService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const priceCents = parsePrice(price);
    if (priceCents !== null && !Number.isSafeInteger(priceCents)) {
      setError("Informe um preço válido, como 120,50.");
      return;
    }
    const durationMinutes = Number(hours) * 60 + Number(minutes);
    if (!name.trim() || durationMinutes < 15 || (priceCents !== null && (!Number.isSafeInteger(priceCents) || priceCents > 99999999))) {
      setError("Informe um nome, um preço válido e duração de pelo menos 15 minutos.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const response = await fetch("/api/portal-servicos", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(editing ? { id: editing.id } : {}), name: name.trim(), priceCents, durationMinutes }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível salvar o serviço.");
        return;
      }
      onSaved(result.service);
    } catch (error) {
      console.error("Falha na comunicação ao salvar serviço:", error);
      setError("Não foi possível conectar ao servidor. Verifique a conexão e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="service-form-title" className="overflow-hidden rounded-lg border border-[#e4e4e4]">
      <h2 id="service-form-title" className="bg-[#333] px-4 py-3 text-base font-semibold text-white">
        {editing ? "Editar serviço" : "Informações de Cadastro de Serviços"}
      </h2>
      <form onSubmit={saveService} className="space-y-5 p-5 sm:p-8">
        <div>
          <label htmlFor="service-name" className="mb-2 block text-sm font-semibold">Nome do serviço*:</label>
          <input id="service-name" type="text" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
          <p className="mt-2 text-sm text-[#666]">Cadastre apenas serviços unitários.</p>
        </div>
        <div>
          <label htmlFor="service-price" className="mb-2 block text-sm font-semibold">Preço unitário:</label>
          <div className="flex overflow-hidden rounded-lg border border-[#d9dce1] bg-white focus-within:border-[#11a7c0]">
            <span className="flex items-center border-r border-[#d9dce1] px-3 text-sm text-[#666]">R$</span>
            <input id="service-price" type="text" inputMode="decimal" placeholder="0,00" value={price} onChange={(event) => setPrice(event.target.value)} onBlur={() => {
              const cents = parsePrice(price);
              if (cents !== null && Number.isSafeInteger(cents) && cents <= 99999999) {
                setPrice((cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
              }
            }} className="min-w-0 flex-1 px-3 py-2.5 text-sm outline-none" />
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Duração do atendimento*:</legend>
          <div className="flex gap-3">
            <select aria-label="Horas de duração" value={hours} onChange={(event) => setHours(event.target.value)} className={`${fieldClass} max-w-36`}>
              {Array.from({ length: 13 }, (_, hour) => <option key={hour} value={hour}>{hour}h</option>)}
            </select>
            <select aria-label="Minutos de duração" value={minutes} onChange={(event) => setMinutes(event.target.value)} className={`${fieldClass} max-w-36`}>
              {[0, 15, 30, 45].map((minute) => <option key={minute} value={minute}>{String(minute).padStart(2, "0")}m</option>)}
            </select>
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-center gap-2 border-t border-[#e4e4e4] pt-5">
          <button type="button" onClick={onBack} disabled={saving} className="rounded-lg border border-[#dedede] bg-white px-5 py-3 text-sm font-semibold hover:bg-[#f5f5f5] disabled:opacity-50">Voltar</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-[#10a9bf] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0e98ad] disabled:opacity-50">{saving ? "Salvando..." : "Salvar serviço"}</button>
        </div>
      </form>
    </section>
  );
}
