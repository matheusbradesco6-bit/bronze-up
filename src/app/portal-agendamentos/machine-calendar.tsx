"use client";

import CalendarAppointments from "./calendar-appointments";
import { appointmentMachines, endTime, localDateString, type Machine, type PortalAppointment } from "./portal-appointment";
import type { PortalBlock } from "./portal-block";
import { calendarEndMinutes, calendarHours, calendarStartMinutes } from "./calendar-hours";
import CancelAppointmentButton from "./cancel-appointment-button";
import EditAppointmentButton from "./edit-appointment-button";

const quarterHours = [0, 15, 30, 45];
const machines: { id: Machine; name: string; color: string }[] = [
  { id: "sunray", name: "Sunray", color: "bg-[#fbd7e8] text-[#672846]" },
  { id: "fiorini", name: "Fiorini", color: "bg-gradient-to-r from-[#e7b650] via-[#ffe18a] to-[#e7b650] text-[#533b0d]" },
];

export function MachineCalendar({ date, appointments, blocks, blocksUnavailable, onSlot, canceling, onCancel, onEdit }: { date: Date; appointments: PortalAppointment[]; blocks: PortalBlock[]; blocksUnavailable: boolean; onSlot: (date: Date, time: string) => void; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void }) {
  const dayStart = Date.parse(`${localDateString(date)}T00:00:00Z`);
  const intervals = blocks.map((block) => ({
    block,
    start: (Date.parse(`${block.start}:00Z`) - dayStart) / 60000,
    end: (Date.parse(`${block.end}:00Z`) - dayStart) / 60000,
  })).filter(({ start, end }) => start < calendarEndMinutes && end > calendarStartMinutes);
  return (
    <div className="grid grid-cols-2">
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
                  return (
                    <button
                      type="button"
                      key={minute}
                      aria-label={`Novo agendamento ${machine.name} em ${date.toLocaleDateString("pt-BR")} às ${time}`}
                      disabled={blocked || blocksUnavailable}
                      onClick={() => onSlot(date, time)}
                      className={`block h-[var(--quarter-height)] w-full px-2 text-left text-[10px] font-semibold text-transparent enabled:hover:bg-[#d9efeb] enabled:hover:text-[#292929] enabled:hover:ring-1 enabled:hover:ring-inset enabled:hover:ring-[#6fdbc9] focus-visible:bg-[#d9efeb] focus-visible:text-[#292929] ${minute > 0 ? "border-t border-dotted border-[#d7d7d7]" : ""}`}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
            ))}
            <CalendarAppointments date={date} appointments={appointments} machine={machine.id} canceling={canceling} onCancel={onCancel} onEdit={onEdit} />
            <div className="pointer-events-none absolute inset-0">
              {intervals.map(({ block, start, end }) => (
                <div key={block.id} title={block.reason || undefined} aria-label={block.reason ? `Horário bloqueado: ${block.reason}` : "Horário bloqueado"} className="absolute inset-x-0 flex items-center justify-center overflow-hidden rounded border border-[#8c8c8c] bg-[#b6b6b6] px-1 text-center text-xs font-bold leading-tight text-[#222]" style={{ top: `calc(${(Math.max(start, calendarStartMinutes) - calendarStartMinutes) / 15} * var(--quarter-height))`, height: `calc(${(Math.min(end, calendarEndMinutes) - Math.max(start, calendarStartMinutes)) / 15} * var(--quarter-height))` }}>
                  {block.reason}
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}

export function OtherAppointments({ date, appointments, canceling, onCancel, onEdit }: { date: Date; appointments: PortalAppointment[]; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void }) {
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
            <p className="font-bold">{appointment.customerName}</p>
            <p>{appointment.services.map((service) => service.name).join(", ")}</p>
            <p>Banho de lua: {appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}</p>
            {appointment.notes && <p className="break-words italic">Obs.: {appointment.notes}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
