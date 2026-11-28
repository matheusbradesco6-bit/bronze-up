"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import BlockAgendaForm from "./block-agenda-form";

export default function BlockDialog({ date, onClose, onSaved }: { date: string; onClose: () => void; onSaved: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} onClose={onClose} onCancel={(event) => { if (saving) event.preventDefault(); }} aria-labelledby="create-block-title" className="m-auto max-h-[90vh] w-[min(95vw,770px)] overflow-y-auto rounded-xl bg-[#fafafa] text-[#333] shadow-2xl backdrop:bg-black/50">
      <header className="flex items-center justify-between gap-3 bg-[#333] px-5 py-3 text-white">
        <h2 id="create-block-title" className="text-base font-semibold">Criar novo Bloqueio de Agenda</h2>
        <button type="button" disabled={saving} aria-label="Fechar" onClick={() => dialogRef.current?.close()} className="rounded-full p-1 hover:bg-white/10"><X className="size-5" /></button>
      </header>
      <div className="p-5">
        <BlockAgendaForm date={date} time="08:00" layout="stacked" onSaved={onSaved} onSavingChange={setSaving} onClose={() => dialogRef.current?.close()} />
      </div>
    </dialog>
  );
}
