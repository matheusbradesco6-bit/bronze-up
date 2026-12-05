"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppointmentDialog from "./appointment-dialog";
import AfterBookingMessage from "./after-booking-message";
import AutomaticMessages from "./automatic-messages";
import AvailableTimesPanel from "./available-times-panel";
import { validAvailabilityAppointments, validAvailabilityBlocks } from "./available-times";
import AppointmentList from "./appointment-list";
import ClientList from "./client-list";
import BirthdayList from "./birthday-list";
import AbsentClients from "./absent-clients";
import LoyaltyList from "./loyalty-list";
import ServiceList from "./service-list";
import PackageList from "./package-list";
import BlocksList from "./blocks-list";
import BlockDialog from "./block-dialog";
import ReminderContent from "./reminder-content";
import StockPreview from "./stock-preview";
import { MachineCalendar, OtherAppointments } from "./machine-calendar";
import MiniCalendar from "./mini-calendar";
import MonthCalendar from "./month-calendar";
import { appointmentCustomerNames, appointmentDepositText, endTime, localDateString, type PortalAppointment, type PortalAppointmentDetail } from "./portal-appointment";
import type { PortalBlock } from "./portal-block";
import { simulatedClientProfiles } from "./portal-client";
import { emptyAutomaticMessages, emptyAutomaticMessageStatus, isAutomaticMessageStatus, type AutomaticMessageKey } from "./automatic-message";
import { calendarHours } from "./calendar-hours";
import { shiftCalendarDate, type CalendarView } from "./calendar-date";
import "./calendar-mobile.css";
import {
  Bell,
  Boxes,
  Cake,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LayoutGrid,
  List,
  MessageCircle,
  MoreVertical,
  Package,
  Plus,
  Star,
  Trophy,
  UserRoundX,
  UsersRound,
} from "lucide-react";
import AppointmentMessageActions from "./appointment-message-actions";

const menuItems = [
  { label: "Clientes", icon: UsersRound },
  { label: "Serviços", icon: LayoutGrid },
];

const agendaItems = [
  { label: "Calendário", icon: CalendarDays },
  { label: "Listagem", icon: List },
  { label: "Bloqueios", icon: CalendarDays },
];

const clientItems = [
  { label: "Listagem", icon: List },
  { label: "Aniversários", icon: Cake },
  { label: "Sumidos", icon: UserRoundX },
  { label: "Avaliações", icon: Star },
  { label: "Fidelidade", icon: Trophy },
];

const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const quarterHours = [0, 15, 30, 45];


export default function BookingPortal({ demoMode = false }: { demoMode?: boolean }) {
  const router = useRouter();
  const [logoutError, setLogoutError] = useState("");
  const [demoNotice, setDemoNotice] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [view, setView] = useState<CalendarView>("daily");
  const [menuVisible, setMenuVisible] = useState(false);
  const [availableTimesOpen, setAvailableTimesOpen] = useState(false);
  const [availabilityMoonBath, setAvailabilityMoonBath] = useState(false);
  const [messagesVisited, setMessagesVisited] = useState(false);
  const demoMessages = useRef(emptyAutomaticMessages());
  const [savedAppointmentMessage, setSavedAppointmentMessage] = useState<{ savedId?: string; simulated?: PortalAppointmentDetail; messageAppointment?: unknown } | null>(null);
  const [section, setSection] = useState<"calendar" | "availability" | "list" | "blocks" | "clients" | "birthdays" | "absent" | "loyalty" | "services" | "packages" | "reminders" | "register-reminders" | "stock" | "automatic-messages">("calendar");
  const isReminderSection = section === "reminders" || section === "register-reminders";
  const reminderDrafts = useRef<Record<string, string>>({});
  const [todayReminder, setTodayReminder] = useState<{ date: string; pending: boolean } | null>(null);
  const [today, setToday] = useState("");
  const [reminderStatusError, setReminderStatusError] = useState("");
  const reminderStatusLoadId = useRef(0);
  const [clientsVersion, setClientsVersion] = useState(0);
  const [clientCode, setClientCode] = useState("");
  const [appointment, setAppointment] = useState<{ date: Date; time: string; editing?: PortalAppointmentDetail } | null>(null);
  const [editError, setEditError] = useState("");
  const [loadingEdit, setLoadingEdit] = useState(false);
  const editLoadingRef = useRef(false);
  const [blockDate, setBlockDate] = useState<Date | null>(null);
  const [appointments, setAppointments] = useState<PortalAppointment[]>([]);
  const simulatedAppointments = useRef<Record<string, PortalAppointmentDetail>>({});
  const [suggestionsNow, setSuggestionsNow] = useState(() => new Date());
  const [loadingAppointments, setLoadingAppointments] = useState(!demoMode);
  const [appointmentError, setAppointmentError] = useState("");
  const appointmentLoadId = useRef(0);
  const [cancelingAppointment, setCancelingAppointment] = useState(false);
  const cancelingAppointmentRef = useRef(false);
  const [cancelError, setCancelError] = useState("");
  const [blocks, setBlocks] = useState<PortalBlock[]>([]);
  const [loadingBlocks, setLoadingBlocks] = useState(!demoMode);
  const [blocksError, setBlocksError] = useState("");
  const blocksLoadId = useRef(0);

  const refreshTodayReminder = useCallback(async () => {
    const id = ++reminderStatusLoadId.current;
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    setToday(date);
    try {
      const response = await fetch(`/api/portal-lembretes?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível verificar o lembrete de hoje.");
      if (typeof result.content !== "string" || typeof result.acknowledged !== "boolean") throw new Error("Resposta inválida ao verificar o lembrete de hoje.");
      if (id !== reminderStatusLoadId.current) return;
      setTodayReminder({ date, pending: !!result.content.trim() && !result.acknowledged });
      setReminderStatusError("");
    } catch (error) {
      if (id !== reminderStatusLoadId.current) return;
      console.error("Falha ao verificar o lembrete de hoje:", error);
      setReminderStatusError("Não foi possível verificar o lembrete de hoje.");
    }
  }, []);

  async function editAppointment(id: string) {
    if (demoMode) {
      const detail = simulatedAppointments.current[id];
      if (!detail) {
        setEditError("Não foi possível encontrar o agendamento simulado.");
        return;
      }
      const [year, month, day] = detail.date.split("-").map(Number);
      const phone = detail.phone.replace(/\D/g, "");
      const clientId = detail.simulatedClientId ?? (phone ? `telefone-${phone}` : `${detail.id}-0`);
      const profile = demoProfiles.find((entry) => entry.client.id === clientId);
      setAppointment({ date: new Date(year, month - 1, day), time: detail.time, editing: { ...detail, clientId, skinType: profile?.client.skinType ?? null } });
      return;
    }
    if (editLoadingRef.current) return;
    editLoadingRef.current = true;
    setLoadingEdit(true);
    setEditError("");
    try {
      const response = await fetch(`/api/portal-agendamentos?id=${encodeURIComponent(id)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) { setEditError(result.error || "Não foi possível carregar o agendamento."); return; }
      const detail: PortalAppointmentDetail = result.appointment;
      const [year, month, day] = detail.date.split("-").map(Number);
      setAppointment({ date: new Date(year, month - 1, day), time: detail.time, editing: detail });
    } catch (error) {
      console.error("Falha ao carregar agendamento:", error);
      setEditError("Não foi possível carregar o agendamento. Verifique a conexão.");
    } finally { editLoadingRef.current = false; setLoadingEdit(false); }
  }

  const loadBlocks = useCallback(async (signal?: AbortSignal) => {
    const id = ++blocksLoadId.current;
    setLoadingBlocks(true);
    setBlocksError("");
    try {
      const response = await fetch("/api/portal-bloqueios", { cache: "no-store", signal });
      const result = await response.json();
      if (id !== blocksLoadId.current) return;
      if (!response.ok) {
        setBlocksError(result.error || "Não foi possível carregar os bloqueios.");
        return;
      }
      if (!validAvailabilityBlocks(result.blocks)) throw new Error("Dados de bloqueios inválidos.");
      setBlocks(result.blocks);
    } catch (error) {
      if (!signal?.aborted && id === blocksLoadId.current) {
        console.error("Falha na comunicação ao carregar bloqueios:", error);
        setBlocksError("Não foi possível carregar os bloqueios. Verifique a conexão.");
      }
    } finally {
      if (!signal?.aborted && id === blocksLoadId.current) setLoadingBlocks(false);
    }
  }, []);

  const loadAppointments = useCallback(async (signal?: AbortSignal) => {
    const loadId = ++appointmentLoadId.current;
    setLoadingAppointments(true);
    setAppointmentError("");
    try {
      const response = await fetch("/api/portal-agendamentos", { cache: "no-store", signal });
      const result = await response.json();
      if (loadId !== appointmentLoadId.current) return;
      if (!response.ok) {
        setAppointmentError(result.error || "Não foi possível carregar os agendamentos.");
        return;
      }
      if (!validAvailabilityAppointments(result.appointments)) throw new Error("Dados de agendamentos inválidos.");
      setAppointments(result.appointments);
    } catch (error) {
      if (!signal?.aborted && loadId === appointmentLoadId.current) {
        console.error("Falha na comunicação ao carregar agendamentos:", error);
        setAppointmentError("Não foi possível carregar os agendamentos. Verifique a conexão.");
      }
    } finally {
      if (!signal?.aborted && loadId === appointmentLoadId.current) setLoadingAppointments(false);
    }
  }, []);

  const updateAppointmentMessageStatus = useCallback(async (id: string, kind: AutomaticMessageKey, sent: boolean) => {
    if (demoMode) {
      const current = simulatedAppointments.current[id];
      if (current) simulatedAppointments.current[id] = { ...current, messageStatus: { ...(current.messageStatus ?? emptyAutomaticMessageStatus()), [kind]: sent } };
      setAppointments((items) => items.map((item) => item.id === id
        ? { ...item, messageStatus: { ...(item.messageStatus ?? emptyAutomaticMessageStatus()), [kind]: sent } }
        : item));
      setDemoNotice("Checklist simulado atualizado nesta prévia; nenhum dado real foi alterado.");
      return;
    }
    const response = await fetch("/api/portal-agendamentos/mensagens", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, kind, sent }),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
        ? result.error : "Não foi possível salvar o checklist.";
      throw new Error(message);
    }
    if (typeof result !== "object" || result === null || !("messageStatus" in result) || !isAutomaticMessageStatus(result.messageStatus)) {
      throw new Error("Resposta inválida ao salvar o checklist.");
    }
    const messageStatus = result.messageStatus;
    setAppointments((items) => items.map((item) => item.id === id ? { ...item, messageStatus } : item));
  }, [demoMode]);

  async function cancelAppointment(item: PortalAppointment) {
    if (demoMode) {
      if (!window.confirm(`Remover o agendamento simulado de ${appointmentCustomerNames(item)}?`)) return;
      delete simulatedAppointments.current[item.id];
      setAppointments((current) => current.filter((entry) => entry.id !== item.id));
      setDemoNotice("Agendamento simulado removido. Nenhum dado real foi alterado.");
      return;
    }
    if (cancelingAppointmentRef.current || !window.confirm(`Cancelar o agendamento de ${appointmentCustomerNames(item)} em ${item.date.split("-").reverse().join("/")} às ${item.time}? O agendamento será excluído definitivamente, mas o cadastro das clientes será mantido.`)) return;
    cancelingAppointmentRef.current = true;
    setCancelingAppointment(true);
    setCancelError("");
    try {
      const response = await fetch("/api/portal-agendamentos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [item.id] }),
      });
      const result = await response.json();
      if (!response.ok) {
        setCancelError(result.error || "Não foi possível cancelar o agendamento.");
        return;
      }
      if (result.deleted !== 1) {
        setCancelError("O agendamento não foi encontrado. Atualize a agenda para conferir.");
        return;
      }
      appointmentLoadId.current += 1;
      setLoadingAppointments(false);
      setAppointments((current) => current.filter((entry) => entry.id !== item.id));
      setClientsVersion((version) => version + 1);
    } catch (error) {
      console.error("Falha na comunicação ao cancelar agendamento:", error);
      setCancelError("Não foi possível confirmar o cancelamento. Atualize a agenda para conferir.");
    } finally {
      cancelingAppointmentRef.current = false;
      setCancelingAppointment(false);
    }
  }

  useEffect(() => {
    setSelectedDate(new Date());
    setMenuVisible(window.matchMedia("(min-width: 768px)").matches);
  }, []);

  useEffect(() => {
    const update = () => setSuggestionsNow(new Date());
    const interval = window.setInterval(update, 30000);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    function warnUnsaved(event: BeforeUnloadEvent) {
      if (Object.keys(reminderDrafts.current).length) event.preventDefault();
    }
    window.addEventListener("beforeunload", warnUnsaved);
    return () => window.removeEventListener("beforeunload", warnUnsaved);
  }, []);

  useEffect(() => {
    if (demoMode) return;
    const controller = new AbortController();
    void loadAppointments(controller.signal);
    void loadBlocks(controller.signal);
    return () => controller.abort();
  }, [demoMode, loadAppointments, loadBlocks]);

  useEffect(() => {
    if (demoMode) return;
    const statusLoadId = reminderStatusLoadId;
    void refreshTodayReminder();
    const interval = window.setInterval(() => void refreshTodayReminder(), 30000);
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refreshTodayReminder();
    };
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshVisible);
      ++statusLoadId.current;
    };
  }, [demoMode, refreshTodayReminder]);

  const reminderPending = todayReminder?.date === today && todayReminder.pending;

  const weekDates = selectedDate
    ? weekdays.map((_, index) => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() - selectedDate.getDay() + index))
    : [];
  const weekLabel = weekDates.length
    ? `${weekDates[0].toLocaleDateString("pt-BR")} – ${weekDates[6].toLocaleDateString("pt-BR")}`
    : "Carregando...";
  const dayStart = selectedDate ? Date.parse(`${localDateString(selectedDate)}T00:00:00Z`) : null;
  const dayAppointments = dayStart === null ? [] : appointments.filter((item) => {
    const start = Date.parse(`${item.date}T${item.time}:00Z`);
    return start < dayStart + 86400000 && start + item.durationMinutes * 60000 > dayStart;
  });
  const demoProfiles = useMemo(() => demoMode ? simulatedClientProfiles(appointments.flatMap((item) => {
    const detail = simulatedAppointments.current[item.id];
    return detail ? [detail] : [];
  })) : [], [demoMode, appointments]);

  function moveDate(direction: -1 | 1, period: CalendarView) {
    setSelectedDate((current) => current ? shiftCalendarDate(current, direction, period) : current);
  }

  async function logout() {
    setLogoutError("");
    try {
      const response = await fetch("/api/acesso-portal", { method: "DELETE" });
      if (!response.ok) throw new Error("Falha ao encerrar sessão.");
      router.replace("/acesso-portal");
      router.refresh();
    } catch (error) {
      console.error("Falha ao sair do portal:", error);
      setLogoutError("Não foi possível sair do portal. Tente novamente.");
    }
  }

  return (
    <main className="min-h-screen bg-[#ededed] text-[#292929]">
      <header className="sticky top-0 z-30 flex h-[62px] items-center gap-1 border-b border-[#e4e4e4] bg-white px-2 shadow-sm sm:gap-3 sm:px-4">
        <Link href="/administracao/painel" aria-label="Voltar à administração" className="flex shrink-0 items-center">
          <Image
            src="/images/bronze-up/logo-bronze-up-v2-transparent.png"
            alt="Bronze Up"
            width={150}
            height={70}
            className="h-10 w-[94px] object-contain sm:w-[138px]"
            priority
          />
        </Link>
        <button type="button" aria-label={menuVisible ? "Ocultar menu" : "Mostrar menu"} aria-controls="portal-menu" aria-expanded={menuVisible} onClick={() => setMenuVisible((visible) => !visible)} className="inline-flex rounded-md p-2 text-[#555] hover:bg-[#f3f3f3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#795019]">
          <MoreVertical className="size-5" />
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setAppointment({ date: selectedDate ?? new Date(), time: "08:00" })} className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#dedede] px-2 text-xs font-medium hover:bg-[#f7f7f7] sm:gap-2 sm:px-3 sm:text-sm">
            <CalendarDays className="size-4" /> Agendar
          </button>
        </div>
        <div className="ml-auto flex items-center gap-1 text-[#6b6b6b] sm:gap-3">
          {logoutError && <span role="alert" className="text-xs text-red-700">{logoutError}</span>}
          {!demoMode && <button type="button" onClick={() => void logout()} className="rounded-md border border-[#dedede] px-3 py-2 text-xs hover:bg-[#f7f7f7]">Sair</button>}
          <div className="ml-1 hidden size-10 shrink-0 overflow-hidden rounded-full border-2 border-[#c69a3c] bg-white sm:block">
            <Image src="/images/bronze-up/logo-circular-original.png" alt="" width={40} height={40} className="size-full object-cover" />
          </div>
        </div>
      </header>

      {demoMode && <div role="status" className="bg-[#fff4d8] px-4 py-2 text-sm text-[#674916]">Prévia local: dados simulados, sem acessar ou salvar cadastros reais. Os testes ficam nesta aba até recarregar.{demoNotice && ` ${demoNotice}`}</div>}

      <div className="flex min-h-[calc(100vh-62px)] flex-col md:flex-row">
        <aside id="portal-menu" className={`${menuVisible ? "flex" : "hidden"} shrink-0 flex-col bg-[#f7e9e5] text-[#3d2b13] md:w-[138px]`}>
          <div className="border-b border-[#795019]/20 px-4 py-4 text-center text-sm font-semibold">Bronze Up</div>
          <div className="flex items-center gap-2 border-b border-[#795019]/20 px-3 py-3 text-[11px] text-[#49351d]">
            <span className="size-2 rounded-full bg-[#a82d35]" /> WhatsApp desconectado
          </div>
          <nav aria-label="Menu do portal" className="flex max-h-[70dvh] flex-col gap-1 overflow-y-auto p-2 md:max-h-none md:flex-1">
            <button type="button" onClick={() => setAppointment({ date: selectedDate ?? new Date(), time: "08:00" })} className="flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-[#563b17] px-3 py-2.5 text-left text-sm font-semibold text-white transition hover:bg-[#3f2a10] md:min-h-0 md:px-2 md:text-xs">
              <Plus className="size-4 shrink-0" />
              <span>Agendar</span>
            </button>
            <div className="flex flex-col gap-1">
            <details open className="group shrink-0">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-2 py-2.5 text-sm font-semibold text-[#3d2b13] md:min-h-0 md:text-xs [&::-webkit-details-marker]:hidden">
                <CalendarDays className="size-4 shrink-0" />
                <span>Agenda</span>
                <ChevronDown className="ml-auto size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
              </summary>
              <div className="grid grid-cols-2 gap-2 pl-2 sm:grid-cols-3 md:flex md:flex-col md:gap-1">
                {agendaItems.map(({ label, icon: Icon }) => {
                  const active = (label === "Calendário" && section === "calendar") || (label === "Listagem" && section === "list") || (label === "Bloqueios" && section === "blocks");
                  return (
                  <button
                    type="button"
                    key={label}
                    aria-current={active ? "page" : undefined}
                    onClick={label === "Calendário" ? () => { setSection("calendar"); setSelectedDate(new Date()); } : label === "Listagem" ? () => setSection("list") : label === "Bloqueios" ? () => setSection("blocks") : undefined}
                    className={`flex min-h-11 min-w-0 items-center gap-2 rounded-md border px-2 py-2.5 text-left text-sm transition md:min-h-0 md:shrink-0 md:border-0 md:text-xs ${
                      active ? "border-[#704a1c] bg-[#704a1c] font-semibold text-white" : "border-[#dfc9bd] bg-white/70 text-[#49351d] hover:bg-[#ead2cb] hover:text-[#24180a] md:bg-transparent"
                    }`}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                  );
                })}
              </div>
            </details>
            <div>
              <button type="button" aria-expanded={availableTimesOpen} aria-controls="available-times-menu" onClick={() => setAvailableTimesOpen((open) => !open)} className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm font-semibold text-[#3d2b13] transition hover:bg-[#ead2cb] hover:text-[#24180a] md:min-h-0 md:text-xs">
                <Clock3 className="size-4 shrink-0" />
                <span>Horários disponíveis</span>
                <ChevronDown aria-hidden="true" className={`ml-auto size-4 shrink-0 transition-transform ${availableTimesOpen ? "rotate-0" : "-rotate-90"}`} />
              </button>
              <div id="available-times-menu" hidden={!availableTimesOpen} className={availableTimesOpen ? "grid grid-cols-2 gap-2 pl-2 md:block md:pl-4" : "hidden"}>
                {[
                  { label: "Com banho de lua", moonBath: true },
                  { label: "Sem banho de lua", moonBath: false },
                ].map((item) => (
                  <button key={item.label} type="button" aria-current={section === "availability" && availabilityMoonBath === item.moonBath ? "page" : undefined} onClick={() => { setAvailabilityMoonBath(item.moonBath); setSection("availability"); }} className={`min-h-11 min-w-0 rounded-md border px-2 py-2.5 text-left text-sm transition md:block md:min-h-0 md:border-0 md:text-xs ${section === "availability" && availabilityMoonBath === item.moonBath ? "border-[#704a1c] bg-[#704a1c] font-semibold text-white" : "border-[#dfc9bd] bg-white/70 text-[#49351d] hover:bg-[#ead2cb] hover:text-[#24180a] md:bg-transparent"}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            </div>
            {menuItems.map(({ label, icon: Icon }) => (
              label === "Clientes" ? (
                  <details key={label} className="group shrink-0">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-2.5 text-xs font-semibold text-[#3d2b13] [&::-webkit-details-marker]:hidden">
                      <Icon className="size-4 shrink-0" />
                      <span>Clientes</span>
                      <ChevronDown className="ml-auto size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
                    </summary>
                    <div className="flex flex-wrap gap-1 pl-2 md:flex-col">
                      {clientItems.map(({ label: clientLabel, icon: ClientIcon }) => (
                        <button key={clientLabel} type="button" aria-current={(clientLabel === "Listagem" && section === "clients") || (clientLabel === "Aniversários" && section === "birthdays") || (clientLabel === "Sumidos" && section === "absent") || (clientLabel === "Fidelidade" && section === "loyalty") ? "page" : undefined} onClick={clientLabel === "Listagem" ? () => { setClientCode(""); setClientsVersion((version) => version + 1); setSection("clients"); } : clientLabel === "Aniversários" ? () => setSection("birthdays") : clientLabel === "Sumidos" ? () => setSection("absent") : clientLabel === "Fidelidade" ? () => setSection("loyalty") : undefined} className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs transition ${(clientLabel === "Listagem" && section === "clients") || (clientLabel === "Aniversários" && section === "birthdays") || (clientLabel === "Sumidos" && section === "absent") || (clientLabel === "Fidelidade" && section === "loyalty") ? "bg-[#704a1c] font-semibold text-white" : "text-[#49351d] hover:bg-[#ead2cb] hover:text-[#24180a]"}`}>
                          <ClientIcon className="size-4 shrink-0" />
                          <span>{clientLabel}</span>
                        </button>
                      ))}
                    </div>
                  </details>
              ) : label === "Serviços" ? (
                <details key={label} className="group shrink-0">
                  <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-2.5 text-xs font-semibold text-[#3d2b13] [&::-webkit-details-marker]:hidden">
                    <Icon className="size-4 shrink-0" />
                    <span>Serviços</span>
                    <ChevronDown className="ml-auto size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
                  </summary>
                  <div className="flex flex-wrap gap-1 pl-2 md:flex-col">
                    {[
                      { label: "Listagem", icon: List, section: "services" as const },
                      { label: "Pacotes", icon: Package, section: "packages" as const },
                    ].map(({ label: serviceLabel, icon: ServiceIcon, section: serviceSection }) => (
                      <button key={serviceLabel} type="button" aria-current={section === serviceSection ? "page" : undefined} onClick={() => setSection(serviceSection)} className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs transition ${section === serviceSection ? "bg-[#704a1c] font-semibold text-white" : "text-[#49351d] hover:bg-[#ead2cb] hover:text-[#24180a]"}`}>
                        <ServiceIcon className="size-4 shrink-0" />
                        <span>{serviceLabel}</span>
                      </button>
                    ))}
                  </div>
                </details>
              ) : (
                <button
                  type="button"
                  key={label}
                  className="flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs text-[#49351d] transition hover:bg-[#ead2cb] hover:text-[#24180a]"
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{label}</span>
                </button>
              )
            ))}
            <details className="group shrink-0">
              <summary onClick={() => setSection("reminders")} aria-current={section === "reminders" ? "page" : undefined} className={`flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-2.5 text-xs font-semibold [&::-webkit-details-marker]:hidden ${section === "reminders" ? "bg-[#704a1c] text-white" : "text-[#3d2b13] hover:bg-[#ead2cb]"}`}>
                <Bell aria-hidden="true" className={`size-4 shrink-0 ${reminderPending ? "reminder-bell-pending" : ""}`} />
                <span>Lembretes</span>
                {reminderPending && <span className="sr-only">, lembrete de hoje pendente de leitura</span>}
                <ChevronDown className="ml-auto size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden="true" />
              </summary>
              {reminderStatusError && <p role="alert" className="px-2 text-xs text-red-800">{reminderStatusError} <button type="button" className="underline" onClick={() => void refreshTodayReminder()}>Tentar novamente</button></p>}
              <div className="flex flex-wrap gap-1 pl-2 md:flex-col">
                <button type="button" aria-current={section === "register-reminders" ? "page" : undefined} onClick={() => setSection("register-reminders")} className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs transition ${section === "register-reminders" ? "bg-[#704a1c] font-semibold text-white" : "text-[#49351d] hover:bg-[#ead2cb] hover:text-[#24180a]"}`}>
                  <Plus className="size-4 shrink-0" />
                  <span>Cadastrar lembretes</span>
                </button>
              </div>
            </details>
            <button type="button" onClick={() => setSection("stock")} aria-current={section === "stock" ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs font-semibold transition ${section === "stock" ? "bg-[#704a1c] text-white" : "text-[#3d2b13] hover:bg-[#ead2cb]"}`}>
              <Boxes className="size-4 shrink-0" aria-hidden="true" />
              <span>Estoque</span>
            </button>
            <button type="button" onClick={() => { setMessagesVisited(true); setSection("automatic-messages"); }} aria-current={section === "automatic-messages" ? "page" : undefined} className={`flex shrink-0 items-center gap-2 rounded-md px-2 py-2.5 text-left text-xs font-semibold transition ${section === "automatic-messages" ? "bg-[#704a1c] text-white" : "text-[#3d2b13] hover:bg-[#ead2cb]"}`}>
              <MessageCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>Mensagens automáticas</span>
            </button>
          </nav>
          <Link href="/administracao/painel" className="hidden border-t border-[#795019]/20 px-3 py-3 text-center text-[11px] text-[#49351d] hover:text-[#24180a] md:block">
            Voltar à administração
          </Link>
        </aside>

        {messagesVisited && <div hidden={section !== "automatic-messages"} className={section === "automatic-messages" ? "min-w-0 flex-1" : "hidden"}><AutomaticMessages demoMode={demoMode} onDemoSaved={(message) => { demoMessages.current[message.kind] = message; }} /></div>}
        {section === "automatic-messages" ? null : section === "availability" ? (
          selectedDate ? <AvailableTimesPanel date={selectedDate} moonBath={availabilityMoonBath} demoMode={demoMode} demoAppointments={demoMode ? appointments : undefined} demoBlocks={demoMode ? blocks : undefined} onDateChange={setSelectedDate} /> : <p role="status" className="p-6 text-sm">Carregando data...</p>
        ) : demoMode && section !== "calendar" && section !== "stock" && section !== "clients" ? (
          <section className="min-w-0 flex-1 p-6" role="status">Esta seção ainda não está disponível na prévia local.</section>
        ) : section === "stock" ? <StockPreview demoMode={demoMode} /> : section === "services" ? <ServiceList /> : section === "packages" ? <PackageList /> : section === "absent" ? <AbsentClients onViewClient={(code) => { setClientCode(code); setSection("clients"); }} /> : section === "loyalty" ? <LoyaltyList onViewClient={(code) => { setClientCode(code); setSection("clients"); }} /> : section === "birthdays" ? <BirthdayList key={clientsVersion} onViewClient={(code) => { setClientCode(code); setSection("clients"); }} /> : section === "clients" ? <ClientList key={clientsVersion} initialCode={clientCode} demoClients={demoMode ? demoProfiles.map((entry) => entry.client) : undefined} demoHistories={demoMode ? Object.fromEntries(demoProfiles.map((entry) => [entry.client.id, entry.appointments])) : undefined} /> : section === "list" ? <div className="min-w-0 flex-1">{editError && <p role="alert" className="px-4 pt-4 text-sm text-red-700">{editError}</p>}{loadingEdit && <p role="status" className="px-4 pt-4 text-sm">Carregando agendamento...</p>}<AppointmentList appointments={appointments} loading={loadingAppointments || loadingEdit} loadError={appointmentError} onRetry={() => void loadAppointments()} onEdit={(id) => void editAppointment(id)} /></div> : section === "blocks" ? <BlocksList blocks={blocks} loading={loadingBlocks} loadError={blocksError} onRetry={() => void loadBlocks()} onCreate={() => setBlockDate(selectedDate ?? new Date())} /> : (
        <>
        <aside className={`${isReminderSection ? "block" : "hidden"} shrink-0 border-b border-[#d7d7d7] bg-[#f7f7f7] p-3 md:block md:w-[190px] md:border-b-0 md:border-r md:p-2`}>
          <MiniCalendar selectedDate={selectedDate} onMonth={setSelectedDate} onDay={(date) => { setSelectedDate(date); if (!isReminderSection) setView("daily"); }} />
        </aside>

        {isReminderSection ? (
          <section aria-label={section === "register-reminders" ? "Cadastrar lembretes" : "Lembretes"} className="min-w-0 flex-1 bg-[#f5f3f0]">
            <div className="flex flex-wrap items-center gap-2 bg-[#383838] px-4 py-3 text-white">
              <h1 className="mr-auto text-sm font-semibold">{section === "register-reminders" ? "Cadastrar lembretes" : "Lembretes"}</h1>
              <span aria-live="polite" className="text-sm capitalize">
                {selectedDate?.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) ?? "Carregando..."}
              </span>
              <button type="button" aria-label="Dia anterior" onClick={() => moveDate(-1, "daily")} className="grid size-9 place-items-center rounded hover:bg-white/10"><ChevronLeft className="size-4" /></button>
              <button type="button" aria-label="Próximo dia" onClick={() => moveDate(1, "daily")} className="grid size-9 place-items-center rounded hover:bg-white/10"><ChevronRight className="size-4" /></button>
              <button type="button" onClick={() => setSelectedDate(new Date())} className="rounded px-2 py-2 text-sm hover:bg-white/10">Hoje</button>
            </div>
            <div className="flex justify-center p-4 sm:p-8">
              <article aria-label="Post-it de lembretes" className="relative min-h-[420px] w-full max-w-[650px] overflow-hidden rounded-sm bg-[#fff9cb] shadow-[0_12px_28px_rgba(70,50,22,0.18)] sm:min-h-[560px]">
                <div aria-hidden="true" className="absolute inset-y-0 left-0 flex w-7 sm:w-10">
                  <span className="w-1/4 bg-[#c97286]" /><span className="w-1/4 bg-[#7bb3c0]" /><span className="w-1/4 bg-[#a8bf82]" /><span className="w-1/4 bg-[#e2bd72]" />
                </div>
                <div className="ml-7 flex min-h-[420px] flex-col px-5 pb-8 pt-8 sm:ml-10 sm:min-h-[560px] sm:px-8">
                  <p className="text-center text-lg font-bold text-black sm:text-xl">
                    {selectedDate ? `São Paulo, ${selectedDate.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })} - ${selectedDate.toLocaleDateString("pt-BR", { weekday: "long" })}` : "Carregando..."}
                  </p>
                  {selectedDate && <ReminderContent key={localDateString(selectedDate)} date={localDateString(selectedDate)} editing={section === "register-reminders"} drafts={reminderDrafts} onChanged={refreshTodayReminder} />}
                </div>
              </article>
            </div>
          </section>
        ) : (
        <section className="min-w-0 flex-1 overflow-hidden">
          {editError && <p role="alert" className="bg-[#fff9eb] px-4 py-3 text-sm text-red-700">{editError}</p>}
          {cancelError && <p role="alert" className="bg-[#fff9eb] px-4 py-3 text-sm text-red-700">{cancelError} <button type="button" onClick={() => { setCancelError(""); void loadAppointments(); }} className="underline">Atualizar agenda</button></p>}
          {appointmentError && <p role="alert" className="bg-[#fff9eb] px-4 py-3 text-sm text-red-700">{appointmentError} <button type="button" onClick={() => void loadAppointments()} className="underline">Tentar novamente</button></p>}
          {loadingAppointments && <p role="status" className="bg-[#fff9eb] px-4 py-2 text-sm">Carregando agendamentos...</p>}
          {blocksError && <p role="alert" className="bg-[#fff9eb] px-4 py-3 text-sm text-red-700">{blocksError} Os horários estão indisponíveis até o carregamento. <button type="button" onClick={() => void loadBlocks()} className="underline">Tentar novamente</button></p>}
          {loadingBlocks && <p role="status" className="bg-[#fff9eb] px-4 py-2 text-sm">Carregando bloqueios...</p>}
          <div className="flex min-h-[46px] flex-wrap items-center gap-2 bg-[#383838] px-3 py-2 text-white">
            <button type="button" aria-pressed={view === "daily"} onClick={() => setView("daily")} className={`rounded-md px-3 py-2 text-xs ${view === "daily" ? "bg-[#4b4b4b] font-semibold" : "text-white/75 hover:bg-white/10"}`}>Diário</button>
            <button type="button" aria-pressed={view === "weekly"} onClick={() => setView("weekly")} className={`rounded-md px-3 py-2 text-xs ${view === "weekly" ? "bg-[#4b4b4b] font-semibold" : "text-white/75 hover:bg-white/10"}`}>Semanal</button>
            <button type="button" aria-pressed={view === "monthly"} onClick={() => setView("monthly")} className={`rounded-md px-3 py-2 text-xs ${view === "monthly" ? "bg-[#4b4b4b] font-semibold" : "text-white/75 hover:bg-white/10"}`}>Mensal</button>
            <div className="flex w-full items-center gap-1 text-xs sm:ml-auto sm:w-auto sm:gap-3">
              <label htmlFor="mobile-agenda-date" className="sr-only">Escolher data da agenda</label>
              <input id="mobile-agenda-date" type="date" value={selectedDate ? localDateString(selectedDate) : ""} onChange={(event) => {
                if (!event.target.value) return;
                const [year, month, day] = event.target.value.split("-").map(Number);
                setSelectedDate(new Date(year, month - 1, day));
              }} className="min-h-11 min-w-0 flex-1 rounded-md border border-white/30 bg-[#4b4b4b] px-2 text-base text-white sm:hidden" />
              <span className="hidden capitalize sm:inline">
                {view === "weekly" ? weekLabel : view === "monthly" ? selectedDate?.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) ?? "Carregando..." : selectedDate?.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) ?? "Carregando..."}
              </span>
              <button type="button" aria-label={view === "daily" ? "Dia anterior" : view === "weekly" ? "Semana anterior" : "Mês anterior"} onClick={() => moveDate(-1, view)} className="grid size-11 place-items-center rounded hover:bg-white/10 sm:size-auto sm:p-1"><ChevronLeft className="size-4" /></button>
              <button type="button" aria-label={view === "daily" ? "Próximo dia" : view === "weekly" ? "Próxima semana" : "Próximo mês"} onClick={() => moveDate(1, view)} className="grid size-11 place-items-center rounded hover:bg-white/10 sm:size-auto sm:p-1"><ChevronRight className="size-4" /></button>
              <button type="button" onClick={() => setSelectedDate(new Date())} className="min-h-11 rounded px-2 hover:bg-white/10 sm:min-h-0 sm:py-1">Hoje</button>
            </div>
          </div>

          {view !== "monthly" && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[#e4d8c8] bg-[#fffaf2] px-3 py-2 text-xs text-[#594636]">
            <span className="font-semibold">Sugestões:</span>
            <span className="rounded bg-[#e6f4ec] px-1 font-semibold text-[#216442]">Sem BDL · 1h15</span>
            <span className="rounded bg-[#f1e8fa] px-1 font-semibold text-[#663b81]">Com BDL · 1h30</span>
            <span>São alternativas, não reservas. As sugestões evitam o almoço das 12h às 13h. Confira a máquina e o atendimento ao agendar. Agendamento sem máquina bloqueia sugestões nas duas.</span>
            {(loadingAppointments || !!appointmentError || loadingBlocks || !!blocksError) && <span className="font-semibold text-red-800">Sugestões indisponíveis até carregar a agenda e os bloqueios.</span>}
          </div>}

          {view === "daily" && selectedDate && (
            <section aria-label="Agendamentos do dia" className="border-b border-[#dedede] bg-[#fffaf2] p-3 md:hidden">
              <h2 className="text-sm font-semibold">Agendamentos do dia</h2>
              {dayAppointments.length === 0 ? (
                <p className="mt-1 text-sm text-[#685747]">{loadingAppointments ? "Carregando..." : appointmentError ? "Não foi possível carregar os agendamentos." : "Nenhum agendamento neste dia."}</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {dayAppointments.map((item) => (
                    <li key={item.id} className="flex items-start gap-2 rounded-lg border border-[#e4d1bb] bg-white p-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{item.date !== localDateString(selectedDate) && "Continuação · "}{item.time} – {endTime(item.time, item.durationMinutes)} · {appointmentCustomerNames(item)}</p>
                        <p className="break-words text-[#685747]">{item.services.map((service) => service.name).join(", ")}</p>
                        <p className="text-[#685747]">Banho de lua: {item.moonBath === null ? "Não informado" : item.moonBath ? "Sim" : "Não"}</p>
                        {item.depositCents != null && <p className="text-[#685747]">{appointmentDepositText(item.depositCents)}.</p>}
                        <AppointmentMessageActions appointment={item} onStatusChange={updateAppointmentMessageStatus} demoMessages={demoMode ? demoMessages.current : undefined} />
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <button type="button" aria-label={`Cancelar agendamento de ${item.customerName}, ${item.date} às ${item.time}`} disabled={cancelingAppointment} onClick={() => void cancelAppointment(item)} className="grid size-11 shrink-0 place-items-center rounded-md text-lg font-bold text-[#793544] hover:bg-[#fbd7e8] disabled:opacity-50">×</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-[#685747]">Toque em um horário livre abaixo para agendar.</p>
            </section>
          )}
          {view !== "daily" && <p className="bg-white px-3 py-2 text-xs text-[#685747] md:hidden">Deslize a agenda para os lados para ver outros dias.</p>}
          {view === "daily" ? (
          <div className="portal-time-grid grid grid-cols-[52px_minmax(260px,1fr)] overflow-x-auto bg-white">
            <div className="sticky left-0 z-20 border-r border-[#dedede] bg-[#f4f4f4]">
              <div className="flex h-[72px] items-center justify-center border-b border-[#dedede] text-[10px] font-semibold text-[#666]">
                {selectedDate?.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) ?? "—"}
              </div>
              {calendarHours.map((hour) => (
                <div key={hour} className="h-[calc(4*var(--quarter-height))]">
                  {quarterHours.map((minute) => (
                    <div key={minute} className={`flex h-[var(--quarter-height)] items-center justify-end px-1 text-[11px] ${minute === 0 ? "border-t border-[#d8d8d8]" : ""} ${minute % 30 === 0 ? "font-bold text-[#b3262e]" : "text-[#626262]"}`}>
                      {String(hour).padStart(2, "0")}:{String(minute).padStart(2, "0")}
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div className="min-w-[260px]">
              <div className="flex h-[42px] items-center justify-center gap-2 border-b border-[#dedede] bg-[#f7f7f7] text-xs text-[#555]">
                <span className="grid size-6 place-items-center rounded-full bg-[#e7e7e7] text-[#777]">B</span>
                Bronze Up · Agenda
              </div>
              {selectedDate && <>
                <MachineCalendar date={selectedDate} appointments={appointments} blocks={blocks} blocksUnavailable={loadingBlocks || !!blocksError} suggestionsUnavailable={loadingAppointments || !!appointmentError || loadingBlocks || !!blocksError} now={suggestionsNow} onSlot={(date, time) => setAppointment({ date, time })} canceling={cancelingAppointment} onCancel={(item) => void cancelAppointment(item)} onEdit={(item) => void editAppointment(item.id)} onMessageStatusChange={updateAppointmentMessageStatus} demoMessages={demoMode ? demoMessages.current : undefined} />
                <OtherAppointments date={selectedDate} appointments={appointments} canceling={cancelingAppointment} onCancel={(item) => void cancelAppointment(item)} onEdit={(item) => void editAppointment(item.id)} onMessageStatusChange={updateAppointmentMessageStatus} demoMessages={demoMode ? demoMessages.current : undefined} />
              </>}
            </div>
          </div>
                  ) : view === "monthly" ? (
                    selectedDate && <MonthCalendar selectedDate={selectedDate} appointments={appointments} blocks={blocks} onDay={(date) => { setSelectedDate(date); setView("daily"); }} canceling={cancelingAppointment} onCancel={(item) => void cancelAppointment(item)} onEdit={(item) => void editAppointment(item.id)} />
                  ) : (
                    <div className="portal-time-grid overflow-x-auto bg-white">
                      <div className="grid min-w-[1600px] grid-cols-[52px_repeat(7,minmax(220px,1fr))]">
                        <div className="sticky left-0 z-20 border-r border-[#dedede] bg-[#f4f4f4]">
                          <div className="h-[72px] border-b border-[#dedede]" />
                          {calendarHours.map((hour) => (
                            <div key={hour} className="h-[calc(4*var(--quarter-height))]">
                              {quarterHours.map((minute) => (
                                <div key={minute} className={`flex h-[var(--quarter-height)] items-center justify-end px-1 text-[11px] ${minute === 0 ? "border-t border-[#d8d8d8]" : ""} ${minute % 30 === 0 ? "font-bold text-[#b3262e]" : "text-[#626262]"}`}>
                                  {String(hour).padStart(2, "0")}:{String(minute).padStart(2, "0")}
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                        {weekDates.map((date) => {
                          const isSelected = date.toDateString() === selectedDate?.toDateString();
                          return (
                            <div key={date.toISOString()} className={`min-w-0 border-r border-[#dedede] ${isSelected ? "bg-[#fffed3]" : "bg-white"}`}>
                              <div className={`flex h-[42px] items-center justify-center border-b border-[#dedede] bg-[#f4f4f4] text-xs capitalize text-[#555] ${isSelected ? "font-bold" : ""}`}>
                                {weekdays[date.getDay()]} {date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}
                              </div>
                              <MachineCalendar date={date} appointments={appointments} blocks={blocks} blocksUnavailable={loadingBlocks || !!blocksError} suggestionsUnavailable={loadingAppointments || !!appointmentError || loadingBlocks || !!blocksError} now={suggestionsNow} onSlot={(slotDate, time) => setAppointment({ date: slotDate, time })} canceling={cancelingAppointment} onCancel={(item) => void cancelAppointment(item)} onEdit={(item) => void editAppointment(item.id)} onMessageStatusChange={updateAppointmentMessageStatus} demoMessages={demoMode ? demoMessages.current : undefined} />
                              <OtherAppointments date={date} appointments={appointments} canceling={cancelingAppointment} onCancel={(item) => void cancelAppointment(item)} onEdit={(item) => void editAppointment(item.id)} onMessageStatusChange={updateAppointmentMessageStatus} demoMessages={demoMode ? demoMessages.current : undefined} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
        </section>
        )}
        </>
        )}
      </div>
      {appointment && (
        <AppointmentDialog
          demoMode={demoMode}
          demoProfiles={demoMode ? demoProfiles : undefined}
          date={localDateString(appointment.date)}
          time={appointment.time}
          editing={appointment.editing}
          onBlockSaved={() => void loadBlocks()}
          onClose={() => setAppointment(null)}
          onSaved={(date, simulated, savedId, messageAppointment) => {
            const [year, month, day] = date.split("-").map(Number);
            setSelectedDate(new Date(year, month - 1, day));
            setClientsVersion((version) => version + 1);
            if (demoMode && simulated) {
              simulatedAppointments.current[simulated.id] = simulated;
              setAppointments((current) => [...current.filter((entry) => entry.id !== simulated.id), simulated]);
              setDemoNotice("Agendamento simulado na prévia. Nenhum dado real foi alterado.");
            }
            else if (!demoMode) void loadAppointments();
            setSavedAppointmentMessage({ savedId, simulated, messageAppointment });
          }}
        />
      )}
      {!appointment && savedAppointmentMessage && <AfterBookingMessage savedId={savedAppointmentMessage.savedId} simulated={savedAppointmentMessage.simulated} savedAppointment={savedAppointmentMessage.messageAppointment} demoTemplate={demoMessages.current.after_booking.content} onClose={() => setSavedAppointmentMessage(null)} />}
      {blockDate && <BlockDialog date={localDateString(blockDate)} onSaved={() => void loadBlocks()} onClose={() => setBlockDate(null)} />}
    </main>
  );
}
