"use client";

import { useEffect, useState } from "react";
import type { ClientAppointment, PortalClient } from "./portal-client";
import { appointmentDepositText, endTime } from "./portal-appointment";
import { packageSessionText } from "./portal-package-session";

export default function ClientProfile({ client, demoAppointments, onClose }: { client: PortalClient; demoAppointments?: ClientAppointment[]; onClose: () => void }) {
  const [profile, setProfile] = useState<{ client: PortalClient; appointments: ClientAppointment[] } | null>(
    () => demoAppointments ? { client, appointments: demoAppointments } : null,
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (demoAppointments) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/portal-clientes/ficha?id=${encodeURIComponent(client.id)}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível carregar a ficha.");
        if (!result.client || !Array.isArray(result.appointments)) throw new Error("Resposta inválida ao carregar a ficha.");
        setProfile(result);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Falha ao carregar ficha da cliente:", error);
          setError(error instanceof Error ? error.message : "Não foi possível carregar a ficha.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [client.id, demoAppointments]);

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="client-profile-title">
    <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 id="client-profile-title" className="text-lg font-semibold">Ficha da cliente</h2>
        <button type="button" onClick={onClose} className="rounded border px-3 py-1 text-sm">Fechar</button>
      </div>
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {!profile && !error && <p role="status" className="mt-4 text-sm">Carregando ficha...</p>}
      {profile && <>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="font-semibold">Nome</dt><dd>{profile.client.name}</dd></div>
          <div><dt className="font-semibold">Código</dt><dd>{profile.client.code}</dd></div>
          <div><dt className="font-semibold">Telefone</dt><dd>{profile.client.phone || "—"}</dd></div>
          <div><dt className="font-semibold">E-mail</dt><dd>{profile.client.email || "—"}</dd></div>
          <div><dt className="font-semibold">Nascimento</dt><dd>{profile.client.birthDate ? profile.client.birthDate.split("-").reverse().join("/") : "—"}</dd></div>
          <div><dt className="font-semibold">Tipo de pele</dt><dd className="capitalize">{profile.client.skinType || "—"}</dd></div>
          <div className="sm:col-span-2"><dt className="font-semibold">Observações do cadastro</dt><dd className="whitespace-pre-wrap break-words">{profile.client.notes || "—"}</dd></div>
        </dl>
        <h3 className="mt-6 font-semibold">Agendamentos e observações</h3>
        <p className="mt-1 text-xs text-[#685747]">A ficha mostra os agendamentos existentes. Observações alteradas ou de agendamentos excluídos não ficam no histórico.</p>
        {profile.appointments.length === 0 ? <p className="mt-3 text-sm">Nenhum agendamento encontrado.</p> : <ul className="mt-3 space-y-3">
          {[...profile.appointments].sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`)).map((item) => <li key={item.id} className="rounded-lg border border-[#e4d1bb] p-3 text-sm">
            <p className="font-semibold">{item.date.split("-").reverse().join("/")} · {item.time}–{endTime(item.time, item.durationMinutes)}</p>
            <p>{item.services.map((service) => service.name).join(", ")}</p>
            <p>Duração: {item.durationMinutes} minutos</p>
            <p>Banho de lua: {item.moonBath === null ? "Não informado" : item.moonBath ? "Sim" : "Não"}</p>
            {item.packageSession && <p>{packageSessionText(item.packageSession)}</p>}
            {item.otherParticipant && <p>Outra cliente: {item.otherParticipant}</p>}
            {item.depositCents !== null && <p>{appointmentDepositText(item.depositCents)}.</p>}
            <p className="mt-1 whitespace-pre-wrap break-words"><span className="font-semibold">Observações: </span>{item.notes || "—"}</p>
          </li>)}
        </ul>}
      </>}
    </div>
  </div>;
}
