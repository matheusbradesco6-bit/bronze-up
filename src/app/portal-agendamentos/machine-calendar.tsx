"use client";

import { useMemo } from "react";
import CalendarAppointments from "./calendar-appointments";
import { calculateAgendaSuggestions, validAvailabilityAppointments, validAvailabilityBlocks } from "./available-times";
import { appointmentCustomerNames, appointmentDepositText, appointmentMachines, endTime, localDateString, type Machine, type PortalAppointment } from "./portal-appointment";
import type { PortalBlock } from "./portal-block";
import { calendarEndMinutes, calendarHours, calendarStartMinutes } from "./calendar-hours";
import CancelAppointmentButton from "./cancel-appointment-button";
import EditAppointmentButton from "./edit-appointment-button";
import { packageSessionText } from "./portal-package-session";
import AppointmentMessageActions from "./appointment-message-actions";
import type { AutomaticMessage, AutomaticMessageKey } from "./automatic-message";

const quarterHours = [0, 15, 30, 45];
const machines: { id: Machine; name: string; color: string }[] = [
  { id: "sunray", name: "Sunray", color: "bg-[#fbd7e8] text-[#672846]" },
  { id: "fiorini", name: "Fiorini", color: "bg-gradient-to-r from-[#e7b650] via-[#ffe18a] to-[#e7b650] text-[#533b0d]" },
];

export function MachineCalendar({ date, appointments, blocks, blocksUnavailable, suggestionsUnavailable, now, onSlot, canceling, onCancel, onEdit, onMessageStatusChange, demoMessages }: { date: Date; appointments: PortalAppointment[]; blocks: PortalBlock[]; blocksUnavailable: boolean; suggestionsUnavailable: boolean; now: Date; onSlot: (date: Date, time: string) => void; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void; onMessageStatusChange: (id: string, kind: AutomaticMessageKey, sent: boolean) => Promise<void>; demoMessages?: Record<AutomaticMessageKey, AutomaticMessage> }) {
  const dateString = localDateString(date);
  const suggestions = useMemo(() => {
    if (suggestionsUnavailable) return null;
    try {
      if (!validAvailabilityAppointments(appointments) || !validAvailabilityBlocks(blocks)) throw new Error("Dados inválidos na agenda.");
      return {
        withoutMoon: calculateAgendaSuggestions(dateString, appointments, blocks, false, now),
        withMoon: calculateAgendaSuggestions(dateString, appointments, blocks, true, now),
      };
    } catch (error) {
      console.error("Falha ao calcular sugestões da agenda:", error);
      return null;
    }
  }, [appointments, blocks, dateString, now, suggestionsUnavailable]);
  const dayStart = Date.parse(`${localDateString(date)}T00:00:00Z`);
  const intervals = blocks.map((block) => ({
    block,
    start: (Date.parse(`${block.start}:00Z`) - dayStart) / 60000,
    end: (Date.parse(`${block.end}:00Z`) - dayStart) / 60000,
  })).filter(({ start, end }) => start < calendarEndMinutes && end > calendarStartMinutes);
  const allDayBlocks = intervals.filter(({ block }) => block.allDay);
  const allDayReasons = allDayBlocks.map(({ block }) => block.reason).filter(Boolean).join("; ");
  return (
    <>
    {!suggestionsUnavailable && !suggestions && <p role="alert" className="absolute z-30 bg-[#fff1ef] p-2 text-xs text-red-800">Não foi possível calcular as sugestões. Confira os dados da agenda.</p>}
    <div className="relative grid grid-cols-2" style={{ containerType: "inline-size" }}>
      {machines.map((machine) => (
        <section key={machine.id} aria-label={`Agenda ${machine.name}`} className="min-w-0 border-r border-[#dedede]">
          <div className={`flex h-[30px] items-center justify-center text-xs font-semibold ${machine.color}`}>{machine.name}</div>
          <div className="relative">
            {calendarHours.map((hour) => (
              <div key={hour} className="h-[calc(4*var(--quarter-height))] border-b border-[#d8d8d8]">
                {quarterHours.map((minute) => {
                  const time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
                  const slot = hour * 60 + minute;
                  const blocked = intervals.some(({ start, end }) => start < slot + 15 && end > slot);
                  const withoutMoon = suggestions?.withoutMoon[machine.id].includes(time);
                  const withMoon = suggestions?.withMoon[machine.id].includes(time);
                  return (
                    <button
                      type="button"
                      key={minute}
                      aria-label={`Novo agendamento ${machine.name} em ${date.toLocaleDateString("pt-BR")} às ${time}${withoutMoon ? ", sugestão sem banho de lua" : ""}${withMoon ? ", sugestão com banho de lua" : ""}`}
                      disabled={blocked || blocksUnavailable}
                      onClick={() => onSlot(date, time)}
                      className={`group flex h-[var(--quarter-height)] w-full items-center gap-1 overflow-hidden px-1 text-left text-[10px] font-semibold enabled:hover:bg-[#d9efeb] enabled:hover:ring-1 enabled:hover:ring-inset enabled:hover:ring-[#6fdbc9] focus-visible:bg-[#d9efeb] ${minute > 0 ? "border-t border-dotted border-[#d7d7d7]" : ""}`}
                    >
                      {withoutMoon && <span className="whitespace-nowrap rounded bg-[#e6f4ec] px-1 text-[#216442]">Sem BDL</span>}
                      {withMoon && <span className="whitespace-nowrap rounded bg-[#f1e8fa] px-1 text-[#663b81]">Com BDL</span>}
                      {!withoutMoon && !withMoon && <span className="text-transparent group-enabled:group-hover:text-[#292929] group-focus-visible:text-[#292929]">{time}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
            <CalendarAppointments date={date} appointments={appointments} machine={machine.id} canceling={canceling} onCancel={onCancel} onEdit={onEdit} onMessageStatusChange={onMessageStatusChange} demoMessages={demoMessages} />
            <div className="pointer-events-none absolute inset-0">
              {intervals.filter(({ block }) => !block.allDay).map(({ block, start, end }) => (
                <div key={block.id} title={block.reason || undefined} aria-label={block.reason ? `Horário bloqueado: ${block.reason}` : "Horário bloqueado"} className="absolute inset-x-0 flex items-center justify-center overflow-hidden rounded border border-[#8c8c8c] bg-[#b6b6b6] px-1 text-center text-xs font-bold leading-tight text-[#222]" style={{ top: `calc(${(Math.max(start, calendarStartMinutes) - calendarStartMinutes) / 15} * var(--quarter-height))`, height: `calc(${(Math.min(end, calendarEndMinutes) - Math.max(start, calendarStartMinutes)) / 15} * var(--quarter-height))` }}>
                  {block.reason}
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
      {allDayBlocks.length > 0 && (
        <div role="img" aria-label={allDayReasons ? `Folga: ${allDayReasons}` : "Folga: dia inteiro bloqueado"} className="pointer-events-none absolute inset-x-0 bottom-0 top-[30px] z-10 flex items-center justify-center overflow-hidden border border-[#c6b89f] bg-gradient-to-br from-[#f1ece3]/90 via-[#e6ded2]/90 to-[#d8cbb8]/90">
          <span aria-hidden="true" className="-rotate-[18deg] select-none font-serif font-semibold tracking-[0.2em] text-[#806b4e]/30" style={{ fontSize: "clamp(2rem, 16cqw, 7rem)" }}>FOLGA</span>
        </div>
      )}
    </div>
    </>
  );
}

export function OtherAppointments({ date, appointments, canceling, onCancel, onEdit, onMessageStatusChange, demoMessages }: { date: Date; appointments: PortalAppointment[]; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void; onMessageStatusChange: (id: string, kind: AutomaticMessageKey, sent: boolean) => Promise<void>; demoMessages?: Record<AutomaticMessageKey, AutomaticMessage> }) {
  const others = appointments.filter((appointment) => appointment.date === localDateString(date) && appointmentMachines(appointment).length === 0);
  if (!others.length) return null;
  return (
    <section aria-label={`Agendamentos sem máquina em ${date.toLocaleDateString("pt-BR")}`} className="border-b border-[#dedede] bg-[#f7f7f7] p-2 text-xs">
      <h3 className="mb-1 font-semibold">Sem máquina identificada</h3>
      <ul className="space-y-1">
        {others.map((appointment) => (
          <li key={appointment.id} className="relative rounded border border-[#c6d9fc] bg-[#dbe8ff] p-2 text-[#234675]">
            <EditAppointmentButton appointment={appointment} disabled={canceling} onEdit={onEdit} />
            <CancelAppointmentButton appointment={appointment} disabled={canceling} onCancel={onCancel} />
            <p className="pr-14 font-semibold">{appointment.time} – {endTime(appointment.time, appointment.durationMinutes)}</p>
            <p className="font-bold">{appointmentCustomerNames(appointment)}</p>
            <p>{appointment.services.map((service) => service.name).join(", ")}</p>
            <p>Banho de lua: {appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}</p>
            {appointment.packageSession && <p>{packageSessionText(appointment.packageSession)}</p>}
            {appointment.depositCents != null && <p className="font-semibold">{appointmentDepositText(appointment.depositCents)}</p>}
            {appointment.notes && <p className="break-words italic">Obs.: {appointment.notes}</p>}
            <AppointmentMessageActions appointment={appointment} onStatusChange={onMessageStatusChange} demoMessages={demoMessages} />
          </li>
        ))}
      </ul>
    </section>
  );
}
