"use client";

import { Pencil } from "lucide-react";
import type { PortalAppointment } from "./portal-appointment";

export default function EditAppointmentButton({ appointment, disabled, onEdit }: {
  appointment: PortalAppointment;
  disabled: boolean;
  onEdit: (appointment: PortalAppointment) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Editar agendamento de ${appointment.customerName}, ${appointment.date} às ${appointment.time}`}
      title="Editar agendamento (LÁPIS)"
      disabled={disabled}
      onClick={() => onEdit(appointment)}
      className="pointer-events-auto absolute right-6 top-0 grid size-6 place-items-center rounded text-current hover:bg-black/10 focus-visible:outline focus-visible:outline-2 disabled:cursor-wait disabled:opacity-50 bg-red-500"
    >
      <Pencil aria-hidden="true" className="size-4" />
    </button>
  );
}
