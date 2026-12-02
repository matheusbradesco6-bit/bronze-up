"use client";

import { useState } from "react";
import AppointmentDialog from "../../portal-agendamentos/appointment-dialog";

export default function AppointmentDemo() {
  const [open, setOpen] = useState(true);
  const [notice, setNotice] = useState("");

  return <main className="min-h-screen bg-[#f7ede6] p-6 text-[#513121]">
    <h1 className="text-xl font-bold">Prévia local do agendamento</h1>
    <p className="mt-2 text-sm">Esta prévia não acessa o banco e não salva agendamentos nem cadastros.</p>
    {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}
    <button type="button" onClick={() => { setNotice(""); setOpen(true); }} className="mt-4 rounded-lg bg-[#10a9bf] px-4 py-2 font-semibold text-white">Abrir agendamento</button>
    {open && <AppointmentDialog demoMode date="2026-12-05" time="08:00" onClose={() => setOpen(false)} onBlockSaved={() => {}} onSaved={() => setNotice("Simulação concluída. Nenhum dado foi salvo.")} />}
  </main>;
}
