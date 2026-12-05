"use client";

import { useState } from "react";
import {
  automaticMessageTypes,
  formatAutomaticMessage,
  isAutomaticMessageKey,
  type AutomaticMessage,
  type AutomaticMessageKey,
  type AutomaticMessageStatus,
  type MessageAppointment,
} from "./automatic-message";
import type { PortalAppointment } from "./portal-appointment";

export default function AppointmentMessageActions({
  appointment,
  onStatusChange,
  demoMessages,
}: {
  appointment: PortalAppointment;
  onStatusChange: (id: string, kind: AutomaticMessageKey, sent: boolean) => Promise<void>;
  demoMessages?: Record<AutomaticMessageKey, AutomaticMessage>;
}) {
  const [busy, setBusy] = useState<AutomaticMessageKey | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const messageStatus: AutomaticMessageStatus = appointment.messageStatus ?? {
    after_booking: false, confirmation: false, after_tan: false,
  };

  async function updateStatus(kind: AutomaticMessageKey, sent: boolean) {
    setBusy(kind);
    setStatus("");
    setError("");
    try {
      await onStatusChange(appointment.id, kind, sent);
      setStatus(sent ? "Etapa marcada como enviada." : "Marcação removida.");
    } catch (updateError) {
      console.error("Falha ao atualizar checklist de mensagens:", updateError);
      setError(updateError instanceof Error ? updateError.message : "Não foi possível salvar o checklist.");
    } finally {
      setBusy(null);
    }
  }

  async function copy(kind: AutomaticMessageKey) {
    if (busy) return;
    setBusy(kind);
    setStatus("");
    setError("");
    try {
      let template: string;
      if (demoMessages) {
        template = demoMessages[kind].content;
      } else {
        const response = await fetch("/api/portal-mensagens-automaticas", { cache: "no-store" });
        const result: unknown = await response.json();
        if (!response.ok) throw new Error("Não foi possível carregar as mensagens automáticas.");
        if (typeof result !== "object" || result === null || !("messages" in result) || !Array.isArray(result.messages)) {
          throw new Error("Resposta inválida ao carregar as mensagens automáticas.");
        }
        const matches = result.messages.filter((entry: unknown) => typeof entry === "object" && entry !== null && "kind" in entry && entry.kind === kind);
        if (matches.length !== 1 || typeof matches[0] !== "object" || matches[0] === null || !("content" in matches[0])
          || typeof matches[0].content !== "string" || !("kind" in matches[0]) || !isAutomaticMessageKey(matches[0].kind)) {
          throw new Error("Não foi possível encontrar o modelo salvo para esta mensagem.");
        }
        template = matches[0].content;
      }
      const messageAppointment: MessageAppointment = {
        customerName: appointment.customerName,
        companionName: appointment.companionName ?? null,
        date: appointment.date,
        time: appointment.time,
        services: appointment.services,
      };
      const text = formatAutomaticMessage(template, messageAppointment, kind);
      if (!navigator.clipboard) throw new Error("Área de transferência indisponível neste navegador.");
      await navigator.clipboard.writeText(text);
      try {
        await onStatusChange(appointment.id, kind, true);
        setStatus("Copiada. Envie à cliente.");
      } catch (updateError) {
        console.error("Mensagem copiada, mas não foi possível salvar o checklist:", updateError);
        setError(`Mensagem copiada, mas o checklist não foi salvo: ${updateError instanceof Error ? updateError.message : "Tente marcar novamente."}`);
      }
    } catch (copyError) {
      console.error("Falha ao copiar mensagem automática:", copyError);
      setError(copyError instanceof Error ? copyError.message : "Não foi possível copiar a mensagem.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-1 border-t border-current/20 pt-0.5" onClick={(event) => event.stopPropagation()}>
      <p role="status" className="sr-only">{status}</p>
      <div className="grid grid-cols-3 gap-1">
        {automaticMessageTypes.map(({ key, label }) => (
          <div key={key} className="flex min-w-0 flex-col items-center">
            <button
              type="button"
              aria-label={`Copiar mensagem de ${label} para ${appointment.customerName}`}
              title={`Copiar mensagem de ${label}`}
              disabled={busy !== null}
              onClick={() => void copy(key)}
              className="min-h-7 w-full truncate rounded border border-current/30 bg-white/70 px-1 text-[9px] font-semibold leading-tight hover:bg-white disabled:opacity-50 sm:min-h-4 sm:text-[9px]"
            >
              {busy === key ? "..." : key === "after_booking" ? "Pós-ag." : key === "confirmation" ? "Confirmação" : "Pós-bronze"}
            </button>
            <label className="flex min-h-6 cursor-pointer items-center justify-center sm:min-h-3">
              <input
                type="checkbox"
                aria-label={`Marcar ${label} como enviada para ${appointment.customerName}`}
                checked={messageStatus[key]}
                disabled={busy !== null}
                onChange={(event) => void updateStatus(key, event.target.checked)}
                className="size-4 accent-green-700 sm:size-3"
              />
            </label>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-1 break-words text-[9px] text-red-800">{error}</p>}
    </div>
  );
}
