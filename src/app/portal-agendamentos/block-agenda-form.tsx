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
const weekdays = [
  { value: 1, label: "Segunda" }, { value: 2, label: "Terça" }, { value: 3, label: "Quarta" },
  { value: 4, label: "Quinta" }, { value: 5, label: "Sexta" }, { value: 6, label: "Sábado" }, { value: 0, label: "Domingo" },
];
type Frequency = "single" | "tuesday-saturday" | "monday-saturday" | "custom";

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
  const [frequency, setFrequency] = useState<Frequency>("single");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([]);
  const repeat = frequency !== "single";

  async function saveBlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const data = new FormData(event.currentTarget);
    if (repeat && !selectedWeekdays.length) {
      setError("Selecione ao menos um dia da semana para repetir.");
      return;
    }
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
          ...(repeat ? { weekdays: selectedWeekdays } : {}),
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
      <p className="text-sm text-[#666]">O bloqueio afeta as duas máquinas. {repeat ? "A data final da repetição é incluída." : "Para dia inteiro, a data final também é incluída."}</p>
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
        <p className="mb-2 text-sm font-semibold">{repeat ? "Repetir até (inclusive) e horário de fim:" : "Data fim:"}</p>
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
            <select id="block-frequency" value={frequency} onChange={(event) => {
              const value = event.target.value;
              if (value !== "single" && value !== "tuesday-saturday" && value !== "monday-saturday" && value !== "custom") return;
              setFrequency(value);
              setError("");
              if (value === "tuesday-saturday") setSelectedWeekdays([2, 3, 4, 5, 6]);
              if (value === "monday-saturday") setSelectedWeekdays([1, 2, 3, 4, 5, 6]);
            }} className={fieldClass}>
              <option value="single">Único</option>
              <option value="tuesday-saturday">De terça a sábado</option>
              <option value="monday-saturday">De segunda a sábado</option>
              <option value="custom">Dias personalizados</option>
            </select>
          </div>
          {repeat && <fieldset>
            <legend className="mb-2 text-sm font-semibold">Dias da semana:</legend>
            <div className="flex flex-wrap gap-2">
              {weekdays.map(({ value, label }) => <button key={value} type="button" aria-pressed={selectedWeekdays.includes(value)} onClick={() => { setFrequency("custom"); setSelectedWeekdays((current) => current.includes(value) ? current.filter((day) => day !== value) : [...current, value]); }} className={`rounded-lg border px-3 py-2 text-sm ${selectedWeekdays.includes(value) ? "border-[#10a9bf] bg-[#10a9bf] text-white" : "border-[#d9dce1] bg-white text-[#333]"}`}>{label}</button>)}
            </div>
            <p className="mt-2 text-sm text-[#666]">O horário escolhido se repete nos dias selecionados, entre as datas informadas. O fim deve ser no mesmo dia, depois do início. Limite de 5.000 ocorrências.</p>
          </fieldset>}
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
