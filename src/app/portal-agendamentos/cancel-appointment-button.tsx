"use client";

import { X } from "lucide-react";
import type { PortalAppointment } from "./portal-appointment";

export default function CancelAppointmentButton({ appointment, disabled, onCancel }: {
  appointment: PortalAppointment;
  disabled: boolean;
  onCancel: (appointment: PortalAppointment) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Cancelar agendamento de ${appointment.customerName}, ${appointment.date} às ${appointment.time}`}
      title="Cancelar agendamento"
      disabled={disabled}
      onClick={() => onCancel(appointment)}
      className="pointer-events-auto absolute right-0 top-0 grid size-6 place-items-center rounded text-current hover:bg-black/10 focus-visible:outline focus-visible:outline-2 disabled:cursor-wait disabled:opacity-50"
    >
      <X aria-hidden="true" className="size-4" />
    </button>
  );
}
