"use client";

import { useEffect, useRef, useState } from "react";
import { formatAfterBookingMessage, type MessageAppointment } from "./automatic-message";
import type { PortalAppointmentDetail } from "./portal-appointment";

function readAppointment(value: unknown): MessageAppointment {
  if (typeof value !== "object" || value === null || !("customerName" in value) || typeof value.customerName !== "string"
    || !("companionName" in value) || (value.companionName !== null && typeof value.companionName !== "string")
    || !("date" in value) || typeof value.date !== "string"
    || !("time" in value) || typeof value.time !== "string"
    || !("services" in value) || !Array.isArray(value.services)
    || !value.services.every((service: unknown) => typeof service === "object" && service !== null && "name" in service && typeof service.name === "string")) {
    throw new Error("Resposta inválida ao consultar o agendamento salvo.");
  }
  return { customerName: value.customerName, companionName: value.companionName, date: value.date, time: value.time, services: value.services };
}

export default function AfterBookingMessage({ savedId, simulated, savedAppointment, demoTemplate, onClose }: {
  savedId?: string;
  simulated?: PortalAppointmentDetail;
  savedAppointment?: unknown;
  demoTemplate?: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [copyStatus, setCopyStatus] = useState("");
  const [copyError, setCopyError] = useState("");

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      setMessage("");
      try {
        let appointment: MessageAppointment;
        let template: string;
        if (simulated) {
          appointment = readAppointment({ ...simulated, companionName: simulated.companionName ?? null });
          template = demoTemplate ?? "";
        } else {
          if (savedAppointment !== undefined) {
            appointment = readAppointment(savedAppointment);
          } else {
            if (!savedId) throw new Error("Não foi possível identificar o agendamento salvo. Consulte a agenda.");
            const appointmentResponse = await fetch(`/api/portal-agendamentos?id=${encodeURIComponent(savedId)}`, { cache: "no-store", signal: controller.signal });
            if (!appointmentResponse.ok) throw new Error("Não foi possível carregar o agendamento. Tente novamente.");
            const appointmentResult: unknown = await appointmentResponse.json();
            if (typeof appointmentResult !== "object" || appointmentResult === null || !("appointment" in appointmentResult)) throw new Error("Resposta inválida ao consultar o agendamento salvo.");
            appointment = readAppointment(appointmentResult.appointment);
          }
          const templateResponse = await fetch("/api/portal-mensagens-automaticas", { cache: "no-store", signal: controller.signal });
          if (!templateResponse.ok) throw new Error("Não foi possível carregar o modelo de mensagem. Tente novamente.");
          const templateResult: unknown = await templateResponse.json();
          if (typeof templateResult !== "object" || templateResult === null || !("messages" in templateResult) || !Array.isArray(templateResult.messages)) throw new Error("Resposta inválida ao consultar o modelo.");
          const matches: unknown[] = templateResult.messages.filter((entry: unknown) => typeof entry === "object" && entry !== null && "kind" in entry && entry.kind === "after_booking");
          if (matches.length > 1 || (matches.length === 1 && (typeof matches[0] !== "object" || matches[0] === null || !("content" in matches[0]) || typeof matches[0].content !== "string"))) throw new Error("Resposta inválida ao consultar o modelo.");
          template = matches.length === 1 && typeof matches[0] === "object" && matches[0] !== null && "content" in matches[0] && typeof matches[0].content === "string" ? matches[0].content : "";
        }
        const result = formatAfterBookingMessage(template, appointment);
        if (active) setMessage(result);
      } catch (loadError) {
        if (active) setError(controller.signal.aborted ? "A consulta demorou demais. Tente novamente." : loadError instanceof Error ? loadError.message : "Não foi possível preparar a mensagem.");
      } finally {
        window.clearTimeout(timeout);
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; controller.abort(); window.clearTimeout(timeout); };
  }, [savedId, simulated, savedAppointment, demoTemplate, retry]);

  async function copy() {
    setCopyError("");
    setCopyStatus("");
    try {
      if (!navigator.clipboard) throw new Error("Área de transferência indisponível.");
      await navigator.clipboard.writeText(message);
      setCopyStatus("Mensagem copiada.");
    } catch (error) {
      console.error("Falha ao copiar mensagem de pós-agendamento:", error);
      setCopyError("Não foi possível copiar. Selecione o texto e copie usando o comando do aparelho.");
    }
  }

  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby="after-booking-title" className="m-auto max-h-[90dvh] w-[min(95vw,700px)] overflow-y-auto rounded-xl bg-white p-4 text-[#333] shadow-2xl backdrop:bg-black/50 sm:p-6">
      <h2 id="after-booking-title" className="text-lg font-semibold">Agendamento salvo</h2>
      <p className="mt-2 text-sm text-[#66563f]">Confira a mensagem de pós-agendamento antes de copiar. Nenhuma mensagem é enviada automaticamente.</p>
      {loading ? <p role="status" className="mt-4 text-sm">Preparando mensagem...</p> : error ? (
        <div className="mt-4">
          <p role="alert" className="text-sm text-red-800">{error}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-2 min-h-11 text-sm font-semibold text-[#704a1c] underline">Tentar novamente</button>
        </div>
      ) : (
        <div className="mt-4">
          <label htmlFor="after-booking-preview" className="text-sm font-semibold">Mensagem de pós-agendamento</label>
          <textarea id="after-booking-preview" readOnly rows={9} value={message} className="mt-2 block w-full resize-y rounded-lg border border-[#d9dce1] bg-white p-3 text-base leading-relaxed" />
          {copyStatus && <p role="status" className="mt-2 text-sm text-green-700">{copyStatus}</p>}
          {copyError && <p role="alert" className="mt-2 text-sm text-red-800">{copyError}</p>}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {!loading && !error && <button type="button" onClick={() => void copy()} className="min-h-11 rounded-lg bg-[#704a1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#563b17]">Copiar mensagem</button>}
        <button type="button" onClick={() => dialogRef.current?.close()} className="min-h-11 rounded-lg border border-[#ad9c8b] px-4 py-2 text-sm font-semibold text-[#3d2b13]">Fechar</button>
      </div>
    </dialog>
  );
}
