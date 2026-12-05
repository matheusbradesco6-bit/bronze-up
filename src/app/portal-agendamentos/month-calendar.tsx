"use client";

import { appointmentCustomerNames, appointmentDepositText, appointmentMachines, endTime, localDateString, type PortalAppointment } from "./portal-appointment";
import type { PortalBlock } from "./portal-block";
import CancelAppointmentButton from "./cancel-appointment-button";
import EditAppointmentButton from "./edit-appointment-button";

const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function MonthCalendar({ selectedDate, appointments, blocks, onDay, canceling, onCancel, onEdit }: { selectedDate: Date; appointments: PortalAppointment[]; blocks: PortalBlock[]; onDay: (date: Date) => void; canceling: boolean; onCancel: (appointment: PortalAppointment) => void; onEdit: (appointment: PortalAppointment) => void }) {
  const year = selectedDate.getFullYear();
  const month = selectedDate.getMonth();
  const offset = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const days = Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
    const day = index - offset + 1;
    return day > 0 && day <= count ? new Date(year, month, day) : null;
  });

  return (
    <div className="overflow-x-auto bg-white">
      <section aria-label="Calendário mensal" className="min-w-[700px]">
        <div className="grid grid-cols-7 border-b border-[#dedede] bg-[#f4f4f4]">
          {weekdays.map((day) => <div key={day} className="border-r border-[#dedede] px-2 py-3 text-center text-xs font-semibold">{day}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {days.map((date, index) => {
            if (!date) return <div key={`empty-${index}`} className="min-h-32 border-b border-r border-[#dedede] bg-[#f7f7f7]" />;
            const day = localDateString(date);
            const start = `${day}T00:00`;
            const nextDay = localDateString(new Date(year, month, date.getDate() + 1));
            const end = `${nextDay}T00:00`;
            const dayBlocks = blocks.filter((block) => block.start < end && block.end > start);
            const dayAppointments = appointments.filter((appointment) => {
              const appointmentStart = Date.parse(`${appointment.date}T${appointment.time}:00Z`);
              return appointmentStart < Date.parse(`${end}:00Z`) && appointmentStart + appointment.durationMinutes * 60000 > Date.parse(`${start}:00Z`);
            });
            return (
              <article key={day} aria-label={`Dia ${date.toLocaleDateString("pt-BR")}`} onClick={(event) => {
                if (!(event.target instanceof Element) || !event.target.closest("button")) onDay(date);
              }} className={`min-h-32 min-w-0 cursor-pointer border-b border-r border-[#dedede] p-1.5 ${day === localDateString(selectedDate) ? "bg-[#fffdf0]" : "bg-white"}`}>
                <button type="button" aria-label={`Abrir dia ${date.toLocaleDateString("pt-BR")}`} onClick={() => onDay(date)} className="mb-1 min-h-11 min-w-11 rounded px-2 py-1 text-xs font-bold hover:bg-[#e2f4f1] focus-visible:outline focus-visible:outline-2">{date.getDate()}</button>
                <div className="space-y-1">
                  {dayBlocks.map((block) => (
                    <div key={block.id} title={block.reason || "Horário bloqueado"} className="rounded border border-[#8c8c8c] bg-[#b6b6b6] px-1 py-1 text-center text-[10px] font-bold leading-tight text-[#222]">
                      {block.reason || "Horário indisponível"}
                    </div>
                  ))}
                  {dayAppointments.map((appointment) => {
                    const machines = appointmentMachines(appointment);
                    const colors = machines.length ? machines : [null];
                    return colors.map((machine) => (
                      <div key={`${appointment.id}-${machine ?? "other"}`} title={`${appointmentCustomerNames(appointment)} · ${appointment.services.map((service) => service.name).join(", ")} · ${appointment.date} ${appointment.time} – ${endTime(appointment.time, appointment.durationMinutes)}${appointment.depositCents != null ? ` · ${appointmentDepositText(appointment.depositCents)}` : ""}${appointment.notes ? ` · Observações: ${appointment.notes}` : ""}`} className={`relative break-words rounded border px-1 py-1 pr-14 text-[10px] leading-tight ${machine === "sunray" ? "border-[#e8a9c5] bg-[#fbd7e8] text-[#672846]" : machine === "fiorini" ? "border-[#c89f48] bg-[#f4d899] text-[#533b0d]" : "border-[#c6d9fc] bg-[#dbe8ff] text-[#234675]"}`}>
                        <EditAppointmentButton appointment={appointment} disabled={canceling} onEdit={onEdit} />
                        <CancelAppointmentButton appointment={appointment} disabled={canceling} onCancel={onCancel} />
                        <span className="font-semibold">{appointment.date === day ? appointment.time : "Continuação"} · {machine === "sunray" ? "Sunray" : machine === "fiorini" ? "Fiorini" : "Sem máquina"}</span>
                        <p>{appointmentCustomerNames(appointment)}</p>
                        {appointment.depositCents != null && <p>{appointmentDepositText(appointment.depositCents)}</p>}
                        {appointment.notes && <p className="line-clamp-2 break-words italic">Obs.: {appointment.notes}</p>}
                      </div>
                    ));
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
