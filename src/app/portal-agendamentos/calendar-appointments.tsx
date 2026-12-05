"use client";

import { appointmentCustomerNames, appointmentDepositText, appointmentMachines, endTime, localDateString, type Machine, type PortalAppointment } from "./portal-appointment";
import { calendarEndMinutes, calendarStartMinutes } from "./calendar-hours";
import CancelAppointmentButton from "./cancel-appointment-button";
import EditAppointmentButton from "./edit-appointment-button";
import { packageSessionText } from "./portal-package-session";
import AppointmentMessageActions from "./appointment-message-actions";
import type { AutomaticMessage, AutomaticMessageKey } from "./automatic-message";

export default function CalendarAppointments({ date, appointments, machine, canceling, onCancel, onEdit, onMessageStatusChange, demoMessages }: { date: Date; appointments: PortalAppointment[]; machine: Machine; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void; onMessageStatusChange: (id: string, kind: AutomaticMessageKey, sent: boolean) => Promise<void>; demoMessages?: Record<AutomaticMessageKey, AutomaticMessage> }) {
  const dayStart = Date.parse(`${localDateString(date)}T00:00:00Z`);
  const entries = appointments.filter((appointment) => appointmentMachines(appointment).includes(machine)).map((appointment) => {
    const start = (Date.parse(`${appointment.date}T${appointment.time}:00Z`) - dayStart) / 60000;
    return { appointment, start: Math.max(start, calendarStartMinutes), end: Math.min(start + appointment.durationMinutes, calendarEndMinutes), column: 0 };
  }).filter((entry) => entry.start < entry.end).sort((a, b) => a.start - b.start || a.end - b.end);

  const groups: { entries: typeof entries; ends: number[]; end: number }[] = [];
  for (const entry of entries) {
    let group = groups[groups.length - 1];
    if (!group || entry.start >= group.end) {
      group = { entries: [], ends: [], end: entry.end };
      groups.push(group);
    }
    let column = group.ends.findIndex((end) => end <= entry.start);
    if (column === -1) column = group.ends.length;
    group.ends[column] = entry.end;
    group.end = Math.max(group.end, entry.end);
    entry.column = column;
    group.entries.push(entry);
  }

  return (
    <div className="pointer-events-none absolute inset-0">
      {groups.flatMap((group) => group.entries.map(({ appointment, start, end, column }) => {
        const colorClass = machine === "sunray"
            ? "border-[#e8a9c5] bg-[#fbd7e8] text-[#672846]"
            : "border-[#c89f48] bg-[#f4d899] text-[#533b0d]";
        return (
        <div
          key={appointment.id}
          className={`pointer-events-auto absolute overflow-y-auto overflow-x-hidden rounded-md border px-1 text-[10px] leading-tight shadow-sm sm:px-2 ${colorClass}`}
          style={{ top: `calc(${(start - calendarStartMinutes) / 15} * var(--quarter-height))`, height: `calc(${(end - start) / 15} * var(--quarter-height))`, left: `${column * 100 / group.ends.length}%`, width: `${100 / group.ends.length}%` }}
          title={`${appointment.time} – ${endTime(appointment.time, appointment.durationMinutes)} · ${appointmentCustomerNames(appointment)} · ${appointment.services.map((service) => service.name).join(", ")} · Banho de lua: ${appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}${appointment.packageSession ? ` · ${packageSessionText(appointment.packageSession)}` : ""}${appointment.depositCents != null ? ` · ${appointmentDepositText(appointment.depositCents)}` : ""}${appointment.notes ? ` · Observações: ${appointment.notes}` : ""}`}
        >
          <div className="flex min-h-full flex-col">
            <div className="relative shrink-0">
              <EditAppointmentButton appointment={appointment} disabled={canceling} onEdit={onEdit} />
              <CancelAppointmentButton appointment={appointment} disabled={canceling} onCancel={onCancel} />
              <p className="pr-14 font-semibold">{appointment.time} – {endTime(appointment.time, appointment.durationMinutes)}</p>
              <p className="truncate font-bold">{appointmentCustomerNames(appointment)}</p>
              <p className="truncate">{appointment.services.map((service) => service.name).join(", ")}</p>
              <p className="truncate">Banho de lua: {appointment.moonBath === null ? "Não informado" : appointment.moonBath ? "Sim" : "Não"}</p>
              {appointment.packageSession && <p className="truncate font-semibold">{packageSessionText(appointment.packageSession)}</p>}
              {appointment.depositCents != null && <p className="truncate font-semibold">{appointmentDepositText(appointment.depositCents)}</p>}
              {appointment.notes && <p className="line-clamp-2 break-words text-[9px] italic opacity-90">Obs.: {appointment.notes}</p>}
            </div>
            <div className="mt-auto shrink-0">
              <AppointmentMessageActions appointment={appointment} onStatusChange={onMessageStatusChange} demoMessages={demoMessages} />
            </div>
          </div>
        </div>
      );
      }))}
    </div>
  );
}
