"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Ban, CalendarDays, CircleDollarSign, UsersRound, X } from "lucide-react";
import BlockAgendaForm from "./block-agenda-form";
import ServiceForm from "./service-form";
import type { PortalService } from "./portal-service";
import { appointmentDepositText, type PortalAppointmentDetail } from "./portal-appointment";
import ClientLookup from "./client-lookup";
import type { ClientAppointment, PortalClient, SkinType } from "./portal-client";
import type { PortalPackage } from "./portal-package";
import { groupPackageSessions, nextPackageSession, validPackageSession, type PackageEnrollment, type PackageSession } from "./portal-package-session";

type AppointmentDialogProps = {
  date: string;
  time: string;
  onClose: () => void;
  onSaved: (date: string, simulated?: PortalAppointmentDetail, savedId?: string, messageAppointment?: unknown) => void;
  onBlockSaved: () => void;
  editing?: PortalAppointmentDetail;
  demoMode?: boolean;
  demoProfiles?: { client: PortalClient; appointments: ClientAppointment[] }[];
};

const fieldClass = "w-full min-w-0 rounded-lg border border-[#d9dce1] bg-white px-3 py-2.5 text-base text-[#333] outline-none focus:border-[#11a7c0] sm:text-sm";
const labelClass = "text-sm font-semibold text-[#333] sm:text-right";
const optionButtonClass = "inline-flex min-h-11 w-full min-w-0 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-center text-sm font-semibold shadow-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08788a]";
const presetDurations = [30, 60, 75, 90];

type BlockConfirmation = { id: string; start: string; end: string; allDay: boolean; reason: string; seriesId: string | null };

function isBlockConfirmation(value: unknown): value is BlockConfirmation {
  if (typeof value !== "object" || value === null) return false;
  return "id" in value && typeof value.id === "string"
    && "start" in value && typeof value.start === "string"
    && "end" in value && typeof value.end === "string"
    && "allDay" in value && value.allDay === false
    && "reason" in value && typeof value.reason === "string"
    && "seriesId" in value && (value.seriesId === null || typeof value.seriesId === "string");
}

function blockConfirmationMessage(blocks: BlockConfirmation[], date: string, time: string, duration: number) {
  const start = `${date}T${time}:00.000000`;
  const end = `${new Date(Date.parse(`${date}T${time}:00Z`) + duration * 60000).toISOString().slice(0, 19)}.000000`;
  const display = (value: string) => `${value.slice(0, 10).split("-").reverse().join("/")} ${value.slice(11, 16)}`;
  const details = blocks.map((block) => {
    const remaining = [
      ...(block.start < start ? [`${display(block.start)} até ${display(start)}`] : []),
      ...(block.end > end ? [`${display(end)} até ${display(block.end)}`] : []),
    ];
    return `• ${display(block.start)} até ${display(block.end)}${block.reason ? ` (${block.reason})` : ""}\n  ${remaining.length ? `Permanecerá bloqueado: ${remaining.join(" e ")}.` : "Este bloqueio será removido."}`;
  }).join("\n");
  return `O agendamento avança sobre um bloqueio que afeta as duas máquinas:\n\n${details}\n\nSomente a ocorrência conflitante será ajustada. Deseja agendar e alterar o bloqueio?`;
}

function appointmentWeekday(value: string) {
  if (!/^\d{4,}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" });
}

export default function AppointmentDialog({ date, time, onClose, onSaved, onBlockSaved, editing, demoMode = false, demoProfiles }: AppointmentDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const companionRef = useRef<HTMLInputElement>(null);
  const focusCompanionRef = useRef(false);
  const [activeTab, setActiveTab] = useState<"appointment" | "block">("appointment");
  const [showServiceForm, setShowServiceForm] = useState(false);
  const [serviceRows, setServiceRows] = useState(() => editing ? editing.services.map((_, index) => index) : [0]);
  const [serviceValues, setServiceValues] = useState<Record<number, string>>(() => Object.fromEntries(editing?.services.map((service, index) => [index, service.id]) ?? []));
  const [services, setServices] = useState<PortalService[]>(() => demoMode ? [
    { id: "demo-sunray", name: "Sunray (exemplo)", priceCents: null, durationMinutes: 75 },
    { id: "demo-fiorini", name: "Fiorini (exemplo)", priceCents: null, durationMinutes: 75 },
  ] : []);
  const [serviceError, setServiceError] = useState("");
  const [serviceNotice, setServiceNotice] = useState("");
  const [loadingServices, setLoadingServices] = useState(!demoMode);
  const nextServiceId = useRef(editing?.services.length ?? 1);
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [savingBlock, setSavingBlock] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [withCompanion, setWithCompanion] = useState(!!editing?.companion);
  const [appointmentDate, setAppointmentDate] = useState(date);
  const [depositExpanded, setDepositExpanded] = useState(false);
  const [depositChoice, setDepositChoice] = useState(() => editing?.depositCents != null ? String(editing.depositCents) : "");
  const [packageChoice, setPackageChoice] = useState<"no" | "yes">(editing?.packageSession ? "yes" : "no");
  const [packages, setPackages] = useState<PortalPackage[]>([]);
  const [enrollments, setEnrollments] = useState<PackageEnrollment[]>([]);
  const [packageLoading, setPackageLoading] = useState(false);
  const [packageError, setPackageError] = useState("");
  const [packageOption, setPackageOption] = useState(editing?.packageSession ? `existing:${editing.packageSession.enrollmentId}` : "");
  const [packageService, setPackageService] = useState(editing?.packageSession?.serviceId ?? "");
  const [packageNumber, setPackageNumber] = useState(editing?.packageSession ? String(editing.packageSession.number) : "");
  const [durationChoice, setDurationChoice] = useState(() => editing ? (presetDurations.includes(editing.durationMinutes) ? String(editing.durationMinutes) : "manual") : "");
  const [manualDuration, setManualDuration] = useState(() => editing && !presetDurations.includes(editing.durationMinutes) ? String(editing.durationMinutes) : "");
  const [customerName, setCustomerName] = useState(editing?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(editing?.phone ?? "");
  const [customerEmail, setCustomerEmail] = useState(editing?.email ?? "");
  const [customerBirthDate, setCustomerBirthDate] = useState(editing?.birthDate ?? "");
  const [skinType, setSkinType] = useState<SkinType | "">(editing?.skinType ?? "");
  const [clientQuery, setClientQuery] = useState("");
  const [selectedClient, setSelectedClient] = useState<PortalClient | null>(null);
  const [selectionNotice, setSelectionNotice] = useState("");
  const packageClientId = selectedClient && !selectedClient.legacyAppointmentId ? selectedClient.id : editing?.clientId ?? editing?.simulatedClientId;

  useEffect(() => {
    if (packageChoice !== "yes") return;
    const controller = new AbortController();
    setPackageLoading(true);
    setPackageError("");
    async function loadPackages() {
      try {
        let catalog: PortalPackage[];
        let clientPackages: PackageEnrollment[];
        if (demoMode) {
          catalog = [
            { id: "demo-3", name: "Pacote exemplo — 3 sessões", priceCents: 0, items: [{ id: "demo-sunray", name: "Sunray (exemplo)", sessions: 3 }, { id: "demo-fiorini", name: "Fiorini (exemplo)", sessions: 3 }] },
            { id: "demo-5", name: "Pacote exemplo — 5 sessões", priceCents: 0, items: [{ id: "demo-sunray", name: "Sunray (exemplo)", sessions: 5 }, { id: "demo-fiorini", name: "Fiorini (exemplo)", sessions: 5 }] },
          ];
          const profile = demoProfiles?.find((entry) => entry.client.id === packageClientId);
          const sessions = (profile?.appointments ?? []).map((item) => item.packageSession).filter((item): item is PackageSession => item != null);
          clientPackages = groupPackageSessions(sessions);
        } else {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
          const [catalogResponse, clientResponse] = await Promise.all([
            fetch("/api/portal-pacotes", { cache: "no-store", signal }),
            packageClientId ? fetch(`/api/portal-clientes/pacotes?id=${encodeURIComponent(packageClientId)}`, { cache: "no-store", signal }) : Promise.resolve(null),
          ]);
          if (!catalogResponse.ok || (clientResponse && !clientResponse.ok)) throw new Error("Falha na consulta de pacotes.");
          const catalogData = await catalogResponse.json();
          const clientData = clientResponse ? await clientResponse.json() : { enrollments: [] };
          if (!Array.isArray(catalogData.packages) || !Array.isArray(clientData.enrollments)) throw new Error("Resposta inválida de pacotes.");
          catalog = catalogData.packages;
          clientPackages = clientData.enrollments;
        }
        if (!catalog.every((item) => item && typeof item.id === "string" && Array.isArray(item.items) && item.items.length > 0
          && validPackageSession({ enrollmentId: "novo", packageId: item.id, packageName: item.name, items: item.items, serviceId: item.items[0]?.id, number: 1 }))
          || !clientPackages.every((entry) => entry && Array.isArray(entry.items) && entry.items.length > 0
            && Array.isArray(entry.used) && entry.used.every((item) => typeof item.serviceId === "string" && Number.isInteger(item.number))
            && validPackageSession({ ...entry, serviceId: entry.items[0]?.id, number: 1 }))) throw new Error("Dados de pacotes inválidos.");
        if (!controller.signal.aborted) { setPackages(catalog); setEnrollments(clientPackages); }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Falha ao carregar pacotes:", error);
          setPackageError("Não foi possível consultar os pacotes. Feche e abra o agendamento para tentar novamente.");
        }
      } finally {
        if (!controller.signal.aborted) setPackageLoading(false);
      }
    }
    void loadPackages();
    return () => controller.abort();
  }, [demoMode, demoProfiles, packageChoice, packageClientId]);

  const selectedEnrollment = packageOption.startsWith("existing:") ? enrollments.find((entry) => entry.enrollmentId === packageOption.slice(9)) : undefined;
  const selectedPackage = packageOption.startsWith("new:") ? packages.find((entry) => entry.id === packageOption.slice(4)) : undefined;
  const packageItems = selectedEnrollment?.items ?? selectedPackage?.items ?? [];
  const packageItem = packageItems.find((item) => item.id === packageService);
  const usedSessions = selectedEnrollment?.used.filter((item) => item.serviceId === packageService).map((item) => item.number) ?? [];
  if (editing?.packageSession && editing.packageSession.enrollmentId === selectedEnrollment?.enrollmentId && editing.packageSession.serviceId === packageService) {
    const ownIndex = usedSessions.indexOf(editing.packageSession.number);
    if (ownIndex >= 0) usedSessions.splice(ownIndex, 1);
  }
  const suggestedSession = packageItem ? nextPackageSession(packageItem.sessions, usedSessions) : null;

  async function saveAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const data = new FormData(event.currentTarget);
    const customerName = String(data.get("customerName") ?? "").trim();
    if (!customerName) {
      setSaveError("Informe o nome do cliente.");
      return;
    }
    let packageSession: PackageSession | null = null;
    if (packageChoice === "yes") {
      const number = Number(packageNumber);
      if (packageLoading || packageError || (!selectedEnrollment && !selectedPackage) || !packageItem
        || !data.getAll("serviceIds").includes(packageService) || !Number.isInteger(number) || number < 1 || number > packageItem.sessions) {
        setSaveError("Selecione o pacote, o serviço incluído no atendimento e uma sessão válida.");
        return;
      }
      const originalUnchanged = editing?.packageSession && selectedEnrollment?.enrollmentId === editing.packageSession.enrollmentId
        && packageService === editing.packageSession.serviceId && number === editing.packageSession.number;
      if (demoMode && !originalUnchanged && number !== suggestedSession
        && !window.confirm(`A sessão sugerida é ${suggestedSession === null ? "nenhuma: todas já estão agendadas" : `${suggestedSession} de ${packageItem.sessions}`}. Você escolheu ${number} de ${packageItem.sessions}. Deseja continuar?`)) return;
      const source = selectedEnrollment ?? selectedPackage;
      if (!source) {
        setSaveError("Selecione um pacote válido.");
        return;
      }
      packageSession = {
        enrollmentId: selectedEnrollment?.enrollmentId ?? crypto.randomUUID(),
        packageId: "packageId" in source ? source.packageId : source.id,
        packageName: "packageName" in source ? source.packageName : source.name,
        items: packageItems, serviceId: packageService, number,
      };
    }
    const durationMinutes = Number(durationChoice === "manual" ? manualDuration : durationChoice);
    const moonBath = data.get("moonBath") === "yes" ? true : data.get("moonBath") === "no" ? false : null;
    if (!editing && moonBath === null) {
      setSaveError("Selecione se haverá banho de lua.");
      return;
    }
    setSaveError("");
    const depositCents = depositChoice ? Number(depositChoice) : null;
    if (depositCents !== null && (!Number.isInteger(depositCents) || depositCents < 1000 || depositCents > 10000 || depositCents % 1000 !== 0)) {
      setSaveError("Selecione um valor para o sinal de agendamento.");
      return;
    }
    if (moonBath && durationMinutes < 90 && !window.confirm(`Para banho de lua, o tempo recomendado é de pelo menos 90 minutos. O tempo selecionado é de ${durationMinutes} minutos. Deseja salvar o agendamento mesmo assim?`)) return;
    if (demoMode) {
      const selectedServices = data.getAll("serviceIds").map((id) => services.find((service) => service.id === id));
      if (selectedServices.some((service) => !service) || selectedServices.length === 0) {
        setSaveError("Selecione um serviço para a simulação.");
        return;
      }
      const companion = withCompanion ? {
        name: String(data.get("companionName") ?? "").trim(),
        phone: String(data.get("companionPhone") ?? "").trim(),
        email: String(data.get("companionEmail") ?? "").trim(),
        birthDate: String(data.get("companionBirthDate") ?? "") || null,
      } : null;
      const simulated: PortalAppointmentDetail = {
        id: editing?.id ?? crypto.randomUUID(),
        simulatedClientId: selectedClient?.id ?? editing?.simulatedClientId,
        customerName,
        companion,
        companionName: companion?.name ?? null,
        phone: String(data.get("phone") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        birthDate: String(data.get("birthDate") ?? "") || null,
        skinType: skinType || null,
        notes: String(data.get("notes") ?? "").trim(),
        date: String(data.get("date")),
        time: String(data.get("time")),
        durationMinutes,
        moonBath,
        depositCents,
        packageSession,
        services: selectedServices.filter((service): service is PortalService => !!service).map(({ id, name }) => ({ id, name })),
      };
      onSaved(simulated.date, simulated);
      dialogRef.current?.close();
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const payload = {
        ...(editing ? { id: editing.id } : {}),
        ...(!editing && selectedClient ? selectedClient.legacyAppointmentId
          ? { sourceAppointmentId: selectedClient.legacyAppointmentId }
          : { selectedClientId: selectedClient.id } : {}),
        customerName,
        companion: withCompanion ? {
          name: String(data.get("companionName") ?? "").trim(),
          phone: String(data.get("companionPhone") ?? "").trim(),
          email: String(data.get("companionEmail") ?? "").trim(),
          birthDate: String(data.get("companionBirthDate") ?? "") || null,
        } : null,
        phone: String(data.get("phone") ?? "").trim(),
        email: String(data.get("email") ?? "").trim(),
        birthDate: String(data.get("birthDate") ?? "") || null,
        skinType: skinType || null,
        notes: String(data.get("notes") ?? "").trim(),
        date: data.get("date"),
        time: data.get("time"),
        durationMinutes,
        moonBath,
        depositCents,
        packageSession: packageSession ? {
          enrollmentId: selectedEnrollment?.enrollmentId ?? null,
          packageId: packageSession.packageId, serviceId: packageSession.serviceId, number: packageSession.number,
        } : null,
        serviceIds: data.getAll("serviceIds"),
      };
      const send = (confirmedClientId?: string, confirmedCompanionId?: string, confirmedBlocks?: BlockConfirmation[], confirmedPackage?: { suggested: number | null; number: number }) => fetch("/api/portal-agendamentos", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, confirmedClientId, confirmedCompanionId, confirmedBlocks, confirmedPackage }),
      });
      let response = await send();
      let result = await response.json();
      let confirmedClientId: string | undefined;
      let confirmedCompanionId: string | undefined;
      let confirmedBlocks: BlockConfirmation[] | undefined;
      let confirmedPackage: { suggested: number | null; number: number } | undefined;
      let confirmations = 0;
      while (response.status === 409 && confirmations < 5) {
        if (result.client && typeof result.client.id === "string" && typeof result.client.name === "string") {
          const companion = result.participant === "companion";
          if ((companion ? confirmedCompanionId : confirmedClientId) || !window.confirm(`O telefone já pertence a "${result.client.name}". É a mesma pessoa que "${companion ? payload.companion?.name : customerName}"?`)) {
            setSaveError("Agendamento não salvo. Confira o nome e o telefone.");
            return;
          }
          if (companion) confirmedCompanionId = result.client.id;
          else confirmedClientId = result.client.id;
        } else if (Array.isArray(result.blocks) && result.blocks.length > 0 && result.blocks.every(isBlockConfirmation)) {
          if (!window.confirm(blockConfirmationMessage(result.blocks, String(payload.date), String(payload.time), durationMinutes))) {
            setSaveError("Agendamento não salvo. Os bloqueios não foram alterados.");
            return;
          }
          confirmedBlocks = result.blocks;
        } else if (result.packageConfirmation && (result.packageConfirmation.suggested === null || typeof result.packageConfirmation.suggested === "number")
          && typeof result.packageConfirmation.number === "number" && typeof result.packageConfirmation.total === "number") {
          const confirmation = result.packageConfirmation;
          if (!window.confirm(`A sessão sugerida é ${confirmation.suggested === null ? "nenhuma: todas já estão agendadas" : `${confirmation.suggested} de ${confirmation.total}`}. Você escolheu ${confirmation.number} de ${confirmation.total}. Deseja continuar?`)) {
            setSaveError("Agendamento não salvo. Confira a sessão do pacote.");
            return;
          }
          confirmedPackage = { suggested: confirmation.suggested, number: confirmation.number };
        } else {
          break;
        }
        confirmations += 1;
        response = await send(confirmedClientId, confirmedCompanionId, confirmedBlocks, confirmedPackage);
        result = await response.json();
      }
      if (!response.ok) {
        setSaveError(result.error || "Não foi possível salvar o agendamento.");
        return;
      }
      if (result.blocksAdjusted) onBlockSaved();
      onSaved(String(data.get("date")), undefined, typeof result.id === "string" ? result.id : undefined, result.messageAppointment);
      dialogRef.current?.close();
    } catch (error) {
      console.error("Falha na comunicação ao salvar agendamento:", error);
      setSaveError("Não foi possível confirmar o salvamento. Verifique a listagem antes de tentar novamente.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    if (withCompanion && focusCompanionRef.current) {
      companionRef.current?.focus();
      focusCompanionRef.current = false;
    }
  }, [withCompanion]);

  const loadServices = useCallback(async (signal?: AbortSignal) => {
      setLoadingServices(true);
      setServiceError("");
      const request = new AbortController();
      const cancel = () => request.abort();
      signal?.addEventListener("abort", cancel, { once: true });
      const timeout = window.setTimeout(() => request.abort(), 15000);
      try {
        const response = await fetch("/api/portal-servicos", { cache: "no-store", signal: request.signal });
        const result = await response.json();
        if (!response.ok) {
          setServiceError(result.error || "Não foi possível carregar os serviços.");
          return;
        }
        setServices(result.services);
      } catch (error) {
        if (!signal?.aborted) {
          console.error("Falha na comunicação ao carregar serviços:", error);
          setServiceError(request.signal.aborted ? "A consulta demorou demais. Verifique a conexão e tente novamente." : "Não foi possível carregar os serviços. Verifique a conexão.");
        }
      } finally {
        window.clearTimeout(timeout);
        signal?.removeEventListener("abort", cancel);
        if (!signal?.aborted) setLoadingServices(false);
      }
  }, []);

  useEffect(() => {
    if (demoMode) return;
    const controller = new AbortController();
    void loadServices(controller.signal);
    return () => controller.abort();
  }, [demoMode, loadServices]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          if (!savingRef.current && !savingBlock) dialogRef.current?.close();
        }
      }}
      aria-label="Agenda"
      className="m-auto max-h-[90dvh] w-[min(95vw,1100px)] max-w-[95vw] overflow-y-auto rounded-xl bg-[#fafafa] text-[#333] shadow-2xl backdrop:bg-black/50"
    >
      <header className="flex items-center justify-between bg-[#333] px-2 pt-2">
        <div className="flex min-w-0 items-end">
          <button type="button" disabled={saving || savingBlock} aria-pressed={activeTab === "appointment"} onClick={() => { setActiveTab("appointment"); setShowServiceForm(false); }} className={`flex items-center gap-2 rounded-t-lg border-t-4 px-3 py-3 text-sm font-semibold sm:px-4 ${activeTab === "appointment" ? "border-[#18a9c2] bg-[#fafafa] text-[#a87324]" : "border-transparent text-white/80 hover:bg-white/10"}`}>
            <CalendarDays className="size-5" /> Agendar
          </button>
          {!editing && !demoMode && <button type="button" disabled={saving || savingBlock} aria-pressed={activeTab === "block"} onClick={() => { setActiveTab("block"); setShowServiceForm(false); }} className={`flex items-center gap-2 rounded-t-lg border-t-4 px-3 py-3 text-sm font-semibold sm:px-4 ${activeTab === "block" ? "border-[#18a9c2] bg-[#fafafa] text-[#168ec8]" : "border-transparent text-white/80 hover:bg-white/10"}`}>
            <Ban className="size-5" /> Bloquear
          </button>}
        </div>
        <button type="button" disabled={saving || savingBlock} aria-label="Fechar" onClick={() => dialogRef.current?.close()} className="mb-2 mr-2 grid size-9 place-items-center rounded-full bg-white text-[#333] hover:bg-[#eee]">
          <X className="size-5" />
        </button>
      </header>

      <div className="px-5 py-7 sm:px-8">
        <div hidden={activeTab !== "appointment" || showServiceForm}>
        <form onSubmit={saveAppointment}>
          <div className="grid gap-5 lg:grid-cols-2 lg:gap-x-10">
            <div className="grid content-start gap-5 lg:order-1">
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-date" className={labelClass}>Data:</label>
                <div className="relative min-w-0">
                  <input id="appointment-date" name="date" type="date" required value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} aria-describedby="appointment-weekday" className={fieldClass} />
                  <span id="appointment-weekday" aria-live="polite" className="pointer-events-none absolute left-[calc(0.75rem+11ch)] right-10 top-1/2 -translate-y-1/2 overflow-hidden whitespace-nowrap text-base text-[#08788a] first-letter:uppercase sm:text-sm">{appointmentWeekday(appointmentDate)}</span>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-customer" className={labelClass}>{withCompanion ? "Nome cliente 1*:" : "Nome cliente*:"}</label>
                <input id="appointment-customer" name="customerName" type="text" maxLength={120} autoComplete="off" required value={customerName} onChange={(event) => {
                  if (selectedClient) { setSelectionNotice("Cliente desmarcada. Confira os dados antes de salvar."); setSkinType(""); setPackageOption(""); setPackageService(""); setPackageNumber(""); }
                  setSelectedClient(null); setCustomerName(event.target.value); setClientQuery(event.target.value);
                }} placeholder="Nome do cliente" className={fieldClass} />
                {!editing && <ClientLookup query={clientQuery} selected={selectedClient} demoProfiles={demoMode ? demoProfiles ?? [] : undefined} includeScheduled={packageChoice === "yes"} onClear={() => {
                  setSelectedClient(null); setClientQuery(customerName); setSelectionNotice("Cliente desmarcada. Confira os dados antes de salvar."); setSkinType(""); setPackageOption(""); setPackageService(""); setPackageNumber("");
                }} onSelect={(client) => {
                  setSelectedClient(client); setClientQuery(""); setSelectionNotice(""); setPackageOption(""); setPackageService(""); setPackageNumber("");
                  setCustomerName(client.name); setCustomerPhone(client.phone); setCustomerEmail(client.email); setCustomerBirthDate(client.birthDate ?? ""); setSkinType(client.skinType ?? "");
                }} />}
                {selectionNotice && <p role="status" className="text-xs text-[#72571f] sm:col-start-2">{selectionNotice}</p>}
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-phone" className={labelClass}>{withCompanion ? "Telefone cliente 1:" : "Telefone:"}</label>
                <div className="flex overflow-hidden rounded-lg border border-[#d9dce1] bg-white focus-within:border-[#11a7c0]">
                  <span className="flex items-center border-r border-[#d9dce1] px-3 text-sm text-[#555]">🇧🇷 +55</span>
                  <input id="appointment-phone" name="phone" type="tel" maxLength={40} autoComplete="off" value={customerPhone} onChange={(event) => {
                    if (selectedClient) { setSelectionNotice("Cliente desmarcada. Confira os dados antes de salvar."); setSkinType(""); setPackageOption(""); setPackageService(""); setPackageNumber(""); }
                    setSelectedClient(null); setCustomerPhone(event.target.value); setClientQuery(event.target.value);
                  }} placeholder="(00) 00000-0000" className="min-w-0 flex-1 px-3 py-2.5 text-base outline-none sm:text-sm" />
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-email" className={labelClass}>{withCompanion ? "E-mail cliente 1:" : "E-mail:"}</label>
                <input id="appointment-email" name="email" type="email" maxLength={254} autoComplete="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} placeholder="Digite o e-mail" className={fieldClass} />
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-birth-date" className={labelClass}>{withCompanion ? "Data de nascimento cliente 1:" : "Data de nascimento:"}</label>
                <input id="appointment-birth-date" name="birthDate" type="date" min="0001-01-01" max="9999-12-31" value={customerBirthDate} onChange={(event) => setCustomerBirthDate(event.target.value)} className={fieldClass} />
              </div>
            </div>

            <div className="grid content-start gap-5 lg:order-3">
              <div className="grid gap-2 sm:grid-cols-[145px_1fr]">
                <span aria-hidden="true" className="hidden sm:block" />
                <button type="button" aria-pressed={withCompanion} onClick={() => { focusCompanionRef.current = !withCompanion; setWithCompanion((value) => !value); }} className={`${optionButtonClass} ${withCompanion ? "border-[#10a9bf] bg-[#e6f8fa] text-[#08788a]" : "border-[#a8d7dc] bg-white text-[#08788a] hover:bg-[#f0fafb]"}`}>
                  <UsersRound aria-hidden="true" className="size-4 shrink-0" />
                  <span>Bronze das amigas</span>
                </button>
              </div>
              {withCompanion && <>
                <div className="border-t border-[#d9dce1] pt-3 text-sm font-semibold text-[#08788a]">Cliente 2</div>
                <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                  <label htmlFor="appointment-companion" className={labelClass}>Nome cliente 2*:</label>
                  <input ref={companionRef} id="appointment-companion" name="companionName" type="text" maxLength={120} autoComplete="off" required defaultValue={editing?.companion?.name} placeholder="Nome da cliente 2" className={fieldClass} />
                </div>
                <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                  <label htmlFor="appointment-companion-phone" className={labelClass}>Telefone cliente 2:</label>
                  <div className="flex overflow-hidden rounded-lg border border-[#d9dce1] bg-white focus-within:border-[#11a7c0]">
                    <span className="flex items-center border-r border-[#d9dce1] px-3 text-sm text-[#555]">🇧🇷 +55</span>
                    <input id="appointment-companion-phone" name="companionPhone" type="tel" maxLength={40} autoComplete="off" defaultValue={editing?.companion?.phone} placeholder="(00) 00000-0000" className="min-w-0 flex-1 px-3 py-2.5 text-base outline-none sm:text-sm" />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                  <label htmlFor="appointment-companion-email" className={labelClass}>E-mail cliente 2:</label>
                  <input id="appointment-companion-email" name="companionEmail" type="email" maxLength={254} autoComplete="off" defaultValue={editing?.companion?.email} placeholder="Digite o e-mail" className={fieldClass} />
                </div>
                <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                  <label htmlFor="appointment-companion-birth-date" className={labelClass}>Data de nascimento cliente 2:</label>
                  <input id="appointment-companion-birth-date" name="companionBirthDate" type="date" min="0001-01-01" max="9999-12-31" defaultValue={editing?.companion?.birthDate ?? ""} className={fieldClass} />
                </div>
              </>}
            </div>

            <div className="grid content-start gap-5 lg:order-2">
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-skin-type" className={labelClass}>{withCompanion ? "Tipo de pele cliente 1:" : "Tipo de pele:"}</label>
                <select id="appointment-skin-type" value={skinType} onChange={(event) => {
                  const value = event.target.value;
                  if (value === "" || value === "branca" || value === "parda" || value === "negra") setSkinType(value);
                }} className={fieldClass}>
                  <option value="">Opcional</option>
                  <option value="branca">Branca</option>
                  <option value="parda">Parda</option>
                  <option value="negra">Negra</option>
                </select>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-start">
                <div className="sm:pt-3 sm:text-right">
                  <label htmlFor="appointment-service" className={labelClass}>Serviço*:</label>
                  {!demoMode && <button type="button" disabled={loadingServices} onClick={() => setShowServiceForm(true)} className="mt-1 block text-sm font-medium text-[#398dcc] hover:text-[#2373b2] disabled:opacity-50 sm:ml-auto">
                    + Criar serviço
                  </button>}
                </div>
                <div className="grid gap-2">
                  {serviceRows.map((id, index) => (
                    <div key={id} className="flex gap-2">
                      <select id={index === 0 ? "appointment-service" : `appointment-service-${id}`} name="serviceIds" aria-label={index === 0 ? undefined : `Serviço ${index + 1}`} required value={serviceValues[id] ?? ""} onChange={(event) => setServiceValues((current) => ({ ...current, [id]: event.target.value }))} disabled={loadingServices || !!serviceError} className={`${fieldClass} min-w-0 disabled:bg-[#f2f2f2] disabled:text-[#777]`}>
                        <option value="">{loadingServices ? "Carregando serviços..." : "Selecione o serviço"}</option>
                        {editing?.services.filter((service, index, list) => list.findIndex((item) => item.id === service.id) === index && service.id === serviceValues[id] && !services.some((item) => item.id === service.id)).map((service) => <option key={service.id} value={service.id}>{service.name} (excluído)</option>)}
                        {services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
                      </select>
                      {index > 0 && (
                        <button type="button" aria-label={`Remover serviço ${index + 1}`} onClick={() => setServiceRows((rows) => rows.filter((row) => row !== id))} className="grid shrink-0 place-items-center rounded-lg bg-[#ef5659] px-4 text-white hover:bg-[#d84447]">
                          <X className="size-5" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button type="button" disabled={serviceRows.length >= 20} onClick={() => { const id = nextServiceId.current++; setServiceRows((rows) => [...rows, id]); }} className="w-full rounded-lg bg-[#10a9bf] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#0e98ad] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08788a] disabled:cursor-not-allowed disabled:opacity-50">
                    + Adicionar Serviço
                  </button>
                  <label htmlFor="appointment-package" className="mt-2 text-sm font-semibold">É pacote?</label>
                  <select id="appointment-package" value={packageChoice} onChange={(event) => { setPackageChoice(event.target.value === "yes" ? "yes" : "no"); setPackageOption(""); setPackageService(""); setPackageNumber(""); }} className={fieldClass}>
                    <option value="no">Não — atendimento avulso</option>
                    <option value="yes">Sim — pacote</option>
                  </select>
                  {packageChoice === "yes" && <>
                    {packageLoading && <p role="status" className="text-sm">Consultando pacotes...</p>}
                    {packageError && <p role="alert" className="text-sm text-red-700">{packageError}</p>}
                    {!selectedClient && !editing && <p className="text-sm text-[#72571f]">Se a cliente já tem pacote, selecione o cadastro dela nas sugestões de nome ou telefone.</p>}
                    <label htmlFor="appointment-package-option" className="text-sm font-semibold">Pacote*</label>
                    <select id="appointment-package-option" required value={packageOption} disabled={packageLoading || !!packageError} onChange={(event) => { setPackageOption(event.target.value); setPackageService(""); setPackageNumber(""); }} className={fieldClass}>
                      <option value="">Selecione o pacote</option>
                      {enrollments.length > 0 && <optgroup label="Pacotes da cliente">{enrollments.map((entry, index) => <option key={entry.enrollmentId} value={`existing:${entry.enrollmentId}`}>{entry.packageName} — pacote {index + 1}</option>)}</optgroup>}
                      {packages.length > 0 && <optgroup label="Iniciar novo pacote">{packages.map((item) => <option key={item.id} value={`new:${item.id}`}>{item.name}</option>)}</optgroup>}
                    </select>
                    {selectedPackage && enrollments.some((entry) => entry.packageId === selectedPackage.id) && <p role="alert" className="rounded-lg bg-[#fff4d8] p-2 text-sm text-[#674916]">A cliente já tem este pacote. Para continuar a sequência, escolha o pacote na seção “Pacotes da cliente”; esta opção inicia outro pacote.</p>}
                    {!packageLoading && !packageError && !packages.length && !enrollments.length && <p role="status" className="text-sm text-[#72571f]">Nenhum pacote cadastrado. Cadastre um pacote na seção Serviços / Pacotes.</p>}
                    {packageOption && <>
                      <label htmlFor="appointment-package-service" className="text-sm font-semibold">Serviço do pacote*</label>
                      <select id="appointment-package-service" required value={packageService} onChange={(event) => { setPackageService(event.target.value); setPackageNumber(""); }} className={fieldClass}>
                        <option value="">Selecione o serviço</option>
                        {packageItems.map((item) => <option key={item.id} value={item.id}>{item.name} — {item.sessions} sessões</option>)}
                      </select>
                      {packageItem && <>
                        <p role="status" className="rounded-lg bg-[#fff4d8] p-2 text-sm text-[#674916]">{suggestedSession === null ? "Todas as sessões deste serviço já estão agendadas." : `Sessão sugerida: ${suggestedSession} de ${packageItem.sessions}.`}</p>
                        {!Object.values(serviceValues).includes(packageService) && <p className="text-sm text-[#72571f]">Selecione também este serviço no atendimento acima.</p>}
                        <label htmlFor="appointment-package-number" className="text-sm font-semibold">Sessão do pacote*</label>
                        <select id="appointment-package-number" required value={packageNumber} onChange={(event) => setPackageNumber(event.target.value)} className={fieldClass}>
                          <option value="">Selecione a sessão</option>
                          {Array.from({ length: packageItem.sessions }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}ª sessão de {packageItem.sessions}{usedSessions.includes(index + 1) ? " — já agendada" : ""}</option>)}
                        </select>
                      </>}
                    </>}
                  </>}
                  {serviceError && <p role="alert" className="text-xs text-red-700">{serviceError} <button type="button" className="underline" onClick={() => void loadServices()}>Tentar novamente</button></p>}
                  {serviceNotice && <p role="status" className="text-xs text-green-700">{serviceNotice}</p>}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-time" className={labelClass}>Hora*:</label>
                <input id="appointment-time" name="time" type="time" step={900} required defaultValue={time} className={fieldClass} />
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <label htmlFor="appointment-duration" className={labelClass}>Tempo do atendimento*:</label>
                <div className="grid gap-2">
                  <select id="appointment-duration" required value={durationChoice} onChange={(event) => setDurationChoice(event.target.value)} className={fieldClass}>
                    <option value="">Selecione o tempo de atendimento</option>
                    {presetDurations.map((minutes) => <option key={minutes} value={minutes}>{minutes} minutos</option>)}
                    <option value="manual">Informar outro tempo</option>
                  </select>
                  {durationChoice === "manual" && <div>
                    <label htmlFor="appointment-duration-manual" className="mb-1 block text-sm">Tempo em minutos (1 a 1.440):</label>
                    <input id="appointment-duration-manual" type="number" min={1} max={1440} step={1} required value={manualDuration} onChange={(event) => setManualDuration(event.target.value)} className={fieldClass} />
                  </div>}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-center">
                <span id="moon-bath-label" className={labelClass}>Banho de lua:</span>
                <div role="radiogroup" aria-labelledby="moon-bath-label" className="flex flex-wrap items-center gap-4 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" name="moonBath" value="yes" required={!editing} defaultChecked={editing?.moonBath === true} /> Sim</label>
                  <label className="flex items-center gap-2"><input type="radio" name="moonBath" value="no" defaultChecked={editing?.moonBath === false} /> Não</label>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-start">
                <label htmlFor="appointment-notes" className={`${labelClass} sm:pt-3`}>Observações:</label>
                <textarea id="appointment-notes" name="notes" rows={3} maxLength={2000} defaultValue={editing?.notes} placeholder="Opcional" className={fieldClass} />
              </div>
            </div>

            <div className="grid content-start gap-5 lg:order-4">
              <div className="grid gap-2 sm:grid-cols-[145px_1fr]">
                <span aria-hidden="true" className="hidden sm:block" />
                <div className="grid gap-2">
                  <button type="button" aria-expanded={depositExpanded} aria-controls={depositExpanded ? "appointment-deposit-fields" : undefined} onClick={() => setDepositExpanded((value) => !value)} className={`${optionButtonClass} ${depositExpanded ? "border-[#10a9bf] bg-[#e6f8fa] text-[#08788a]" : "border-[#a8d7dc] bg-white text-[#08788a] hover:bg-[#f0fafb]"}`}>
                    <CircleDollarSign aria-hidden="true" className="size-4 shrink-0" />
                    <span>Sinal de agendamento</span>
                  </button>
                  {depositExpanded && <div id="appointment-deposit-fields">
                    <label htmlFor="appointment-deposit" className="mb-1 block text-sm font-semibold">Valor do sinal:</label>
                    <select id="appointment-deposit" value={depositChoice} onChange={(event) => setDepositChoice(event.target.value)} className={fieldClass}>
                      <option value="">Sem sinal</option>
                      {Array.from({ length: 10 }, (_, index) => (index + 1) * 1000).map((value) => <option key={value} value={value}>{(value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</option>)}
                    </select>
                    {depositChoice && <p className="mt-2 text-sm font-semibold text-[#08788a]">{appointmentDepositText(Number(depositChoice))}.</p>}
                  </div>}
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-[145px_1fr] sm:items-start">
                <span className={labelClass}>Lembrete:</span>
                <label className="flex items-center gap-2 text-sm text-[#999]">
                  <input type="checkbox" disabled /> Enviar lembrete via WhatsApp
                </label>
              </div>
            </div>
          </div>

          {saveError && <p role="alert" className="mt-4 text-sm text-red-700">{saveError}</p>}
          <div className="mt-8 flex justify-center gap-2 border-t border-[#e4e4e4] pt-6">
            <button type="button" disabled={saving} onClick={() => dialogRef.current?.close()} className="rounded-lg border border-[#dedede] bg-white px-5 py-3 text-sm font-semibold text-[#333] hover:bg-[#f5f5f5]">
              Fechar
            </button>
            <button type="submit" disabled={saving || loadingServices || !!serviceError || (packageChoice === "yes" && (packageLoading || !!packageError))} className="rounded-lg bg-[#10a9bf] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0e98ad] disabled:cursor-not-allowed disabled:opacity-50">
              {saving ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
        </div>
        {showServiceForm && activeTab === "appointment" && <ServiceForm onBack={() => setShowServiceForm(false)} onSaved={(service) => {
          setServices((current) => [...current.filter((item) => item.id !== service.id), service].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
          setServiceNotice("Serviço cadastrado com sucesso.");
          setShowServiceForm(false);
          void loadServices();
        }} />}
        {activeTab === "block" && (
          <BlockAgendaForm date={date} time={time} onSaved={onBlockSaved} onSavingChange={setSavingBlock} onClose={() => dialogRef.current?.close()} />
        )}
      </div>
    </dialog>
  );
}
