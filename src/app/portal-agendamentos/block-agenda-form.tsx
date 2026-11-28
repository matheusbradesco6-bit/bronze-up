"use client";

import { useRef, useState, type FormEvent } from "react";
import BlockDatePicker from "./block-date-picker";

type BlockAgendaFormProps = {
  date: string;
  time: string;
  onClose: () => void;
  onSaved: () => void;
  onSavingChange: (saving: boolean) => void;
  layout?: "inline" | "stacked";
};

const fieldClass = "w-full rounded-lg border border-[#d9dce1] bg-white px-3 py-2.5 text-sm text-[#333] outline-none focus:border-[#11a7c0] disabled:bg-[#f2f2f2] disabled:text-[#999]";
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
const minutes = ["00", "15", "30", "45"];

export default function BlockAgendaForm({ date, time, onClose, onSaved, onSavingChange, layout = "inline" }: BlockAgendaFormProps) {
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState(date);
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const end = new Date(year, month - 1, day, hour, minute + 15);
  const endDate = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`;
  const [selectedEndDate, setSelectedEndDate] = useState(endDate);
  const endHour = String(end.getHours()).padStart(2, "0");
  const endMinute = String(end.getMinutes()).padStart(2, "0");
  const [startHour, startMinute] = time.split(":");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState("");

  async function saveBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const data = new FormData(event.currentTarget);
    savingRef.current = true;
    setSaving(true);
    onSavingChange(true);
    setError("");
    try {
      const response = await fetch("/api/portal-bloqueios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate, endDate: data.get("endDate"), allDay,
          startTime: allDay ? "00:00" : `${data.get("startHour")}:${data.get("startMinute")}`,
          endTime: allDay ? "00:00" : `${data.get("endHour")}:${data.get("endMinute")}`,
          reason: data.get("reason"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível salvar o bloqueio.");
        return;
      }
      onSaved();
      onClose();
    } catch (error) {
      console.error("Falha na comunicação ao salvar bloqueio:", error);
      setError("Não foi possível confirmar o salvamento. Verifique a listagem antes de tentar novamente.");
    } finally {
      savingRef.current = false;
      setSaving(false);
      onSavingChange(false);
    }
  }

  return (
    <form onSubmit={saveBlock} className="space-y-5">
      <p className="text-sm text-[#666]">O bloqueio afeta as duas máquinas. Para dia inteiro, a data final também é incluída.</p>
      <label className={`flex gap-2 text-sm font-semibold ${layout === "stacked" ? "flex-col items-start" : "items-center justify-between"}`}>
        Bloquear dia inteiro:
        <input type="checkbox" role="switch" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-[#e1e3e5] shadow-inner transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-[#10a9bf] peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#8b5e17]" />
      </label>

      <div>
        <p className="mb-2 text-sm font-semibold">Data início:</p>
        <div className={layout === "stacked" ? "grid gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]"}>
          <div className={layout === "inline" ? "col-span-2 min-w-0 sm:col-span-1" : "min-w-0"}>
            <BlockDatePicker value={startDate} onChange={(value) => { setStartDate(value); if (selectedEndDate < value) setSelectedEndDate(value); }} className={fieldClass} />
          </div>
          <select name="startHour" aria-label="Hora de início" defaultValue={startHour} disabled={allDay} className={fieldClass}>
            {hours.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select name="startMinute" aria-label="Minuto de início" defaultValue={startMinute} disabled={allDay} className={fieldClass}>
            {minutes.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Data fim:</p>
        <div className={layout === "stacked" ? "grid gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]"}>
          <input name="endDate" aria-label="Data de fim" type="date" required value={selectedEndDate} onChange={(event) => setSelectedEndDate(event.target.value)} className={`${fieldClass} min-w-0 ${layout === "inline" ? "col-span-2 sm:col-span-1" : ""}`} />
          <select name="endHour" aria-label="Hora de fim" defaultValue={endHour} disabled={allDay} className={fieldClass}>
            {hours.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select name="endMinute" aria-label="Minuto de fim" defaultValue={endMinute} disabled={allDay} className={fieldClass}>
            {minutes.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </div>

      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#398dcc] hover:underline [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">›</span>
          Repetições
        </summary>
        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="block-frequency" className="mb-2 block text-sm font-semibold">Frequência:</label>
            <select id="block-frequency" disabled className={fieldClass}>
              <option>Único</option>
            </select>
          </div>
          <div>
            <label htmlFor="block-repeat" className="mb-2 block text-sm font-semibold">Repete:</label>
            <select id="block-repeat" disabled className={fieldClass}>
              <option>Não se repete</option>
            </select>
          </div>
          <p className="text-sm text-[#666]">Configuração de repetições disponível em uma próxima etapa.</p>
        </div>
      </details>
      <div>
        <label htmlFor="block-reason" className="mb-2 block text-sm font-semibold">Motivo do bloqueio:</label>
        <textarea id="block-reason" name="reason" maxLength={2000} rows={3} className={fieldClass} />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className={`flex flex-col gap-2 border-t border-[#e4e4e4] pt-6 ${layout === "inline" ? "sm:flex-row sm:justify-center" : ""}`}>
        <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-[#dedede] bg-white px-5 py-3 text-sm font-semibold text-[#333] hover:bg-[#f5f5f5] disabled:opacity-50">
          Cancelar
        </button>
        <button type="submit" disabled={saving} className="rounded-lg bg-[#10a9bf] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0e98ad] disabled:opacity-50">
          {saving ? "Salvando..." : "Salvar"}
        </button>
      </div>
    </form>
  );
}
