"use client";

import Image from "next/image";
import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { calculateAvailableTimes, excludePastTimes, validAvailabilityAppointments, validAvailabilityBlocks } from "./available-times";
import MiniCalendar from "./mini-calendar";
import { localDateString } from "./portal-appointment";

type Props = {
  date: Date;
  moonBath: boolean;
  demoMode: boolean;
  onDateChange: (date: Date) => void;
};

type Result = {
  key: string;
  times: ReturnType<typeof calculateAvailableTimes>;
};

export default function AvailableTimesPanel({ date, moonBath, demoMode, onDateChange }: Props) {
  const dateString = localDateString(date);
  const key = `${dateString}-${moonBath}`;
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");

    async function load() {
      try {
        if (demoMode) {
          setResult({ key, times: calculateAvailableTimes(dateString, [], [], moonBath, new Date()) });
          return;
        }
        const [appointmentsResponse, blocksResponse] = await Promise.all([
          fetch("/api/portal-agendamentos", { cache: "no-store", signal: controller.signal }),
          fetch("/api/portal-bloqueios", { cache: "no-store", signal: controller.signal }),
        ]);
        if (!appointmentsResponse.ok || !blocksResponse.ok) throw new Error("Não foi possível consultar a agenda e os bloqueios.");
        const appointmentsData: unknown = await appointmentsResponse.json();
        const blocksData: unknown = await blocksResponse.json();
        if (typeof appointmentsData !== "object" || appointmentsData === null || !("appointments" in appointmentsData)
          || typeof blocksData !== "object" || blocksData === null || !("blocks" in blocksData)
          || !validAvailabilityAppointments(appointmentsData.appointments) || !validAvailabilityBlocks(blocksData.blocks)) {
          throw new Error("Os dados da agenda ou dos bloqueios são inválidos.");
        }
        const times = calculateAvailableTimes(dateString, appointmentsData.appointments, blocksData.blocks, moonBath, new Date());
        if (!controller.signal.aborted) setResult({ key, times });
      } catch (cause) {
        if (!controller.signal.aborted) {
          console.error("Falha ao consultar horários disponíveis:", cause);
          setError("Não foi possível verificar os horários. Tente atualizar antes de compartilhar.");
        }
      }
    }

    void load();
    return () => controller.abort();
  }, [dateString, demoMode, key, moonBath, refresh]);

  useEffect(() => {
    const interval = window.setInterval(() => setRefresh((value) => value + 1), 60000);
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    const refreshVisible = () => {
      if (document.visibilityState === "visible") setRefresh((value) => value + 1);
    };
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(interval);
      window.clearInterval(clock);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, []);

  const times = result?.key === key ? excludePastTimes(dateString, result.times, now) : null;
  const weekday = date.toLocaleDateString("pt-BR", { weekday: "long" });
  const day = date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#f5f3f0] md:flex-row">
      <aside className="shrink-0 border-b border-[#d7d7d7] bg-[#f7f7f7] p-3 md:w-[190px] md:border-b-0 md:border-r md:p-2">
        <div className="w-[174px] max-w-full md:w-full">
          <MiniCalendar selectedDate={date} onDay={onDateChange} onMonth={onDateChange} />
          <button type="button" onClick={() => setRefresh((value) => value + 1)} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#c8b494] bg-white px-3 py-2 text-sm font-semibold text-[#604315] hover:bg-[#fff8e9]">
            <RefreshCw aria-hidden="true" className="size-4" /> Atualizar
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 p-4 sm:p-6">
      {error ? (
        <p role="alert" className="mx-auto max-w-[420px] rounded-lg bg-[#fff1ef] p-4 text-sm text-red-800">{error}</p>
      ) : !times ? (
        <p role="status" className="mx-auto max-w-[420px] p-4 text-sm">Verificando horários disponíveis...</p>
      ) : (
        <>
          {times.unidentified && <p role="status" className="mx-auto mb-3 max-w-[420px] rounded-lg bg-[#fff4d8] p-3 text-sm text-[#674916]">Há agendamento sem máquina identificada. Por segurança, o horário foi bloqueado nas duas máquinas.</p>}
          <p className="mx-auto mb-2 max-w-[420px] text-sm font-semibold text-[#674916]">{moonBath ? "Com banho de lua" : "Sem banho de lua"}</p>
          <article aria-label="Horários disponíveis para compartilhar" className="relative mx-auto w-full overflow-hidden rounded-xl bg-[#251308] text-white shadow-xl" style={{ containerType: "inline-size", maxWidth: "min(420px, calc((100dvh - 78px) * 768 / 1363))" }}>
            <Image src="/images/bronze-up/horarios-modelo-maquinas-menores.png" alt="" width={768} height={1363} className="block h-auto w-full" />
            <h1 className="sr-only">Horários disponíveis — {moonBath ? "com" : "sem"} banho de lua</h1>
            <p className="absolute left-[30%] top-[31.7%] flex h-[8.8%] w-[29%] flex-col items-center justify-center text-center font-serif font-bold leading-none text-[#321a06]">
              <span className="block whitespace-nowrap first-letter:uppercase" style={{ fontSize: "clamp(11px, 4.6cqw, 22px)" }}>{weekday}</span>
              <span className="mt-[1%] block" style={{ fontSize: "clamp(18px, 8cqw, 36px)" }}>{day}</span>
            </p>
            {[
              { name: "Máquina em Pé", position: "left-[12.2%] w-[29.9%]", times: times.fiorini },
              { name: "Máquina Deitada", position: "left-[57.3%] w-[30.5%]", times: times.sunray },
            ].map((machine) => (
              <section key={machine.name} aria-label={machine.name} className={`absolute top-[72.6%] flex h-[15.5%] items-center justify-center ${machine.position}`}>
                <h2 className="sr-only">{machine.name}</h2>
                {machine.times.length ? (
                  <ul className={`grid h-full w-full items-stretch gap-[2%] ${machine.times.length > 3 ? "grid-cols-2 grid-rows-5" : "grid-cols-1 grid-rows-3"}`}>
                    {machine.times.map((time) => (
                      <li key={time} className="flex items-center justify-center rounded-full border border-[#f3c45a] bg-[#2b1608]/80 font-serif font-semibold leading-none text-[#fff9ed]" style={{ fontSize: machine.times.length > 3 ? "clamp(11px, 4.3cqw, 20px)" : "clamp(14px, 6.3cqw, 28px)" }}>{time}</li>
                    ))}
                  </ul>
                ) : <p className="text-center font-semibold leading-tight" style={{ fontSize: "clamp(10px, 3.4cqw, 16px)" }}>Sem horários disponíveis</p>}
              </section>
            ))}
          </article>
          <p className="mx-auto mt-3 max-w-[420px] text-xs text-[#685747]">Horários sujeitos a alterações; atualize antes de compartilhar. A consulta não reserva o horário.</p>
        </>
      )}
      </div>
    </section>
  );
}
