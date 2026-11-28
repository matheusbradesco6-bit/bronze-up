"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { localDateString } from "./portal-appointment";

const weekdays = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export default function BlockDatePicker({ value, onChange, className }: { value: string; onChange: (date: string) => void; className: string }) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => parseDate(value));
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  const previousRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    (selectedRef.current ?? previousRef.current)?.focus();
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  function select(date: Date) {
    onChange(localDateString(date));
    close();
  }

  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const days = Array.from({ length: 42 }, (_, index) =>
    new Date(month.getFullYear(), month.getMonth(), 1 - firstDay.getDay() + index, 12));

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Data de início"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (open) close();
          else {
            setMonth(parseDate(value));
            setOpen(true);
          }
        }}
        className={`${className} text-left`}
      >
        {parseDate(value).toLocaleDateString("pt-BR")}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Escolher data de início"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              close();
            }
          }}
          className="absolute left-0 top-full z-30 mt-1 w-[min(100%,350px)] min-w-[250px] max-w-[calc(100vw-4rem)] overflow-hidden rounded-md border border-[#dedede] bg-white shadow-xl"
        >
          <div className="flex items-center justify-between bg-[#414141] px-2 py-2 text-white">
            <button ref={previousRef} type="button" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1, 12))} className="rounded p-2 hover:bg-white/10"><ChevronLeft className="size-5" /></button>
            <span aria-live="polite" className="text-sm font-bold capitalize">{month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1, 12))} className="rounded p-2 hover:bg-white/10"><ChevronRight className="size-5" /></button>
          </div>
          <div className="grid grid-cols-7 bg-[#eaf5fc] text-center text-xs font-semibold text-[#333]">
            {weekdays.map((day) => <span key={day} className="py-3">{day}</span>)}
          </div>
          <div className="grid grid-cols-7 p-1">
            {days.map((day) => {
              const date = localDateString(day);
              const selected = date === value;
              return (
                <button
                  key={date}
                  ref={selected ? selectedRef : undefined}
                  type="button"
                  aria-label={day.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })}
                  aria-pressed={selected}
                  onClick={() => select(day)}
                  className={`rounded-md py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#17699f] ${selected ? "bg-[#398dcc] font-semibold text-white" : day.getMonth() !== month.getMonth() ? "text-[#999] hover:bg-[#eee]" : "text-[#222] hover:bg-[#eee]"}`}
                >
                  {String(day.getDate()).padStart(2, "0")}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between border-t border-[#dedede] bg-[#eee] p-3">
            <button type="button" onClick={() => select(new Date())} className="rounded-lg bg-[#398dcc] px-3 py-2 text-sm font-semibold text-white hover:bg-[#287bb9]">Hoje</button>
            <button type="button" onClick={close} className="rounded-lg bg-[#398dcc] px-3 py-2 text-sm font-semibold text-white hover:bg-[#287bb9]">Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
}
