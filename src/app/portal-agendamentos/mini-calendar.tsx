"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { nationalHolidaysForMonth } from "@/lib/brazilian-holidays";
import { shiftCalendarDate } from "./calendar-date";

const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

type Props = {
  selectedDate: Date | null;
  onDay: (date: Date) => void;
  onMonth: (date: Date) => void;
};

export default function MiniCalendar({ selectedDate, onDay, onMonth }: Props) {
  const firstWeekday = selectedDate ? new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1).getDay() : 0;
  const daysInMonth = selectedDate ? new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 0).getDate() : 0;
  const monthHolidays = selectedDate ? nationalHolidaysForMonth(selectedDate.getFullYear(), selectedDate.getMonth()) : [];
  const calendarDays = Array.from({ length: Math.ceil((firstWeekday + daysInMonth) / 7) * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });

  return (
    <section aria-label="Calendário do mês" className="rounded-lg bg-white p-2 shadow-sm">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Mês anterior" onClick={() => { if (selectedDate) onMonth(shiftCalendarDate(selectedDate, -1, "monthly")); }} className="rounded p-1 hover:bg-[#f1f1f1]"><ChevronLeft className="size-4" /></button>
        <p className="text-sm font-semibold capitalize">
          {selectedDate?.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) ?? "Carregando..."}
        </p>
        <button type="button" aria-label="Próximo mês" onClick={() => { if (selectedDate) onMonth(shiftCalendarDate(selectedDate, 1, "monthly")); }} className="rounded p-1 hover:bg-[#f1f1f1]"><ChevronRight className="size-4" /></button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {weekdays.map((day) => (
          <span key={day} className="py-1 text-[9px] font-semibold uppercase text-[#777]">{day}</span>
        ))}
        {calendarDays.map((day, index) => {
          const isSelected = day === selectedDate?.getDate();
          if (day === null) return <span key={index} aria-hidden="true" />;
          const holiday = monthHolidays.find((item) => item.day === day);
          return (
            <button
              type="button"
              key={index}
              aria-label={`${day} de ${selectedDate?.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}${holiday ? `, feriado: ${holiday.name}` : ""}`}
              aria-pressed={isSelected}
              onClick={() => { if (selectedDate) onDay(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), day)); }}
              className={`grid size-6 place-items-center rounded-full text-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#10a9bf] ${holiday ? "ring-2 ring-inset ring-red-600" : ""} ${isSelected ? "bg-[#363636] font-bold text-white" : "text-[#555] hover:bg-[#ededed]"}`}
            >
              {day}
            </button>
          );
        })}
      </div>
      <div className="mt-3 border-t border-[#e5e5e5] pt-2">
        <h2 className="text-[11px] font-semibold text-[#555]">Feriados nacionais</h2>
        {monthHolidays.length ? (
          <ul className="mt-1 space-y-1 text-[10px] text-[#555]">
            {monthHolidays.map((holiday) => <li key={`${holiday.day}-${holiday.name}`}><span className="font-semibold text-red-700">{holiday.day}</span> – {holiday.name}</li>)}
          </ul>
        ) : <p className="mt-1 text-[10px] text-[#777]">Nenhum neste mês.</p>}
      </div>
    </section>
  );
}
