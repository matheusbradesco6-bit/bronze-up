"use client";

import { useEffect, useRef, useState } from "react";
import { automaticMessageTypes, emptyAutomaticMessages, isAutomaticMessageKey, type AutomaticMessage, type AutomaticMessageKey } from "./automatic-message";

type Messages = Record<AutomaticMessageKey, AutomaticMessage>;

function parseMessages(value: unknown): Messages {
  if (!Array.isArray(value)) throw new Error("Resposta inválida ao carregar as mensagens.");
  const messages = emptyAutomaticMessages();
  const seen = new Set<AutomaticMessageKey>();
  const entries: unknown[] = value;
  for (const item of entries) {
    if (typeof item !== "object" || item === null || !("kind" in item) || !isAutomaticMessageKey(item.kind)
      || !("content" in item) || typeof item.content !== "string" || item.content.length > 5000
      || !("version" in item) || typeof item.version !== "number" || !Number.isSafeInteger(item.version) || item.version < 1 || item.version > 2147483647 || seen.has(item.kind)) {
      throw new Error("Resposta inválida ao carregar as mensagens.");
    }
    seen.add(item.kind);
    messages[item.kind] = { kind: item.kind, content: item.content, version: item.version };
  }
  return messages;
}

export default function AutomaticMessages({ demoMode, onDemoSaved }: { demoMode: boolean; onDemoSaved?: (message: AutomaticMessage) => void }) {
  const [messages, setMessages] = useState<Messages | null>(demoMode ? emptyAutomaticMessages : null);
  const [drafts, setDrafts] = useState<Messages | null>(demoMode ? emptyAutomaticMessages : null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState<AutomaticMessageKey | null>(null);
  const savingRef = useRef(false);
  const [errors, setErrors] = useState<Partial<Record<AutomaticMessageKey, string>>>({});
  const [saved, setSaved] = useState<AutomaticMessageKey | null>(null);
  const [clipboardBusy, setClipboardBusy] = useState(false);
  const clipboardBusyRef = useRef(false);
  const [clipboardStatus, setClipboardStatus] = useState<{ kind: AutomaticMessageKey; message: string; error: boolean } | null>(null);
  const textareas = useRef<Partial<Record<AutomaticMessageKey, HTMLTextAreaElement | null>>>({});

  useEffect(() => {
    if (demoMode) return;
    const controller = new AbortController();
    async function load() {
      setLoadError("");
      try {
        const response = await fetch("/api/portal-mensagens-automaticas", { cache: "no-store", signal: controller.signal });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "Não foi possível carregar as mensagens.";
          throw new Error(message);
        }
        if (typeof result !== "object" || result === null || !("messages" in result)) throw new Error("Resposta inválida ao carregar as mensagens.");
        const parsed = parseMessages(result.messages);
        if (!controller.signal.aborted) {
          setMessages(parsed);
          setDrafts(parsed);
        }
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Não foi possível carregar as mensagens.");
      }
    }
    void load();
    return () => controller.abort();
  }, [demoMode, reload]);

  async function save(kind: AutomaticMessageKey) {
    if (!messages || !drafts || savingRef.current || clipboardBusyRef.current || drafts[kind].content === messages[kind].content) return;
    const content = drafts[kind].content;
    const version = messages[kind].version;
    savingRef.current = true;
    setSaving(kind);
    setErrors((current) => ({ ...current, [kind]: undefined }));
    setSaved(null);
    try {
      let nextVersion = version + 1;
      if (!demoMode) {
        const response = await fetch("/api/portal-mensagens-automaticas", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, content, version }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : "Não foi possível salvar a mensagem.";
          throw new Error(message);
        }
        if (typeof result !== "object" || result === null || !("version" in result) || result.version !== nextVersion) throw new Error("Resposta inválida ao salvar a mensagem.");
        nextVersion = result.version;
      }
      setMessages((current) => current && ({ ...current, [kind]: { kind, content, version: nextVersion } }));
      if (demoMode) onDemoSaved?.({ kind, content, version: nextVersion });
      setSaved(kind);
    } catch (error) {
      setErrors((current) => ({ ...current, [kind]: error instanceof Error ? error.message : "Não foi possível salvar a mensagem." }));
    } finally {
      savingRef.current = false;
      setSaving(null);
    }
  }

  async function handleClipboard(kind: AutomaticMessageKey, action: "copy" | "paste") {
    if (!drafts || clipboardBusyRef.current || savingRef.current) return;
    clipboardBusyRef.current = true;
    setClipboardBusy(true);
    setClipboardStatus(null);
    const textarea = textareas.current[kind];
    const content = drafts[kind].content;
    const start = textarea?.selectionStart ?? content.length;
    const end = textarea?.selectionEnd ?? content.length;
    try {
      if (!navigator.clipboard) throw new Error("Área de transferência indisponível neste navegador.");
      if (action === "copy") {
        await navigator.clipboard.writeText(content);
        setClipboardStatus({ kind, message: "Texto copiado.", error: false });
      } else {
        const pasted = await navigator.clipboard.readText();
        const next = content.slice(0, start) + pasted + content.slice(end);
        if (next.length > 5000) throw new Error("O texto ultrapassa o limite de 5.000 caracteres. Reduza-o antes de colar.");
        setDrafts((current) => current && ({ ...current, [kind]: { ...current[kind], content: next } }));
        setSaved(null);
        setClipboardStatus({ kind, message: "Texto colado. Salve a mensagem para guardar as alterações.", error: false });
      }
    } catch (error) {
      console.error("Falha ao acessar a área de transferência:", error);
      setClipboardStatus({
        kind,
        message: error instanceof Error && (error.message.includes("5.000") || error.message.includes("indisponível"))
          ? error.message
          : `Não foi possível ${action === "copy" ? "copiar" : "colar"}. Verifique a permissão do navegador ou use o comando do aparelho.`,
        error: true,
      });
    } finally {
      clipboardBusyRef.current = false;
      setClipboardBusy(false);
    }
  }

  return (
    <section aria-labelledby="automatic-messages-title" className="min-w-0 flex-1 p-3 sm:p-5">
      <div className="rounded-xl bg-white p-4 sm:p-6">
        <h1 id="automatic-messages-title" className="text-base font-semibold">Mensagens automáticas</h1>
        <p className="mt-2 text-sm text-[#66563f]">Cadastre os textos para cada etapa. Esta tela apenas salva as mensagens; o envio automático ainda não está disponível.</p>
        {demoMode && <p className="mt-2 text-sm text-[#66563f]">Na prévia, os textos ficam apenas nesta aba até recarregar.</p>}
        {loadError ? (
          <p role="alert" className="mt-4 text-sm text-red-800">{loadError} <button type="button" className="underline" onClick={() => setReload((value) => value + 1)}>Tentar novamente</button></p>
        ) : !messages || !drafts ? (
          <p role="status" className="mt-4 text-sm">Carregando mensagens...</p>
        ) : (
          <div className="mt-5 flex min-w-0 flex-col gap-4">
            {automaticMessageTypes.map(({ key, label }) => (
              <div key={key} className="min-w-0 w-full rounded-lg border border-[#dedede] bg-[#fafafa] p-3 sm:p-4">
                <label htmlFor={`message-${key}`} className="block text-sm font-semibold text-[#3d2b13]">{label}</label>
                {key === "after_booking"
                  ? <p className="mt-1 text-sm text-[#66563f]">Use os quatro marcadores no texto: {"{nome}"}, {"{data}"}, {"{horario}"} e {"{protocolo}"}. Eles serão preenchidos ao salvar um agendamento.</p>
                  : <p className="mt-1 text-sm text-[#66563f]">Inclua {"{nome}"} no texto para personalizar a mensagem ao copiar. Você também pode usar {"{data}"}, {"{horario}"} e {"{protocolo}"}.</p>}
                <textarea
                  id={`message-${key}`}
                  ref={(element) => { textareas.current[key] = element; }}
                  rows={9}
                  maxLength={5000}
                  value={drafts[key].content}
                  disabled={saving !== null || clipboardBusy}
                  onChange={(event) => {
                    const content = event.target.value;
                    setDrafts((current) => current && ({ ...current, [key]: { ...current[key], content } }));
                    setSaved(null);
                  }}
                  placeholder="Digite ou cole a mensagem aqui..."
                  className="mt-2 block w-full resize-y rounded-lg border border-[#d9dce1] bg-white p-3 text-base leading-relaxed text-[#292929] outline-none focus:border-[#795019] focus:ring-2 focus:ring-[#795019]/20 disabled:opacity-60"
                />
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => void handleClipboard(key, "paste")} disabled={saving !== null || clipboardBusy} aria-label={`Colar em ${label}`} className="min-h-11 rounded-lg border border-[#ad9c8b] bg-white px-4 py-2 text-sm font-semibold text-[#3d2b13] hover:bg-[#f1e7df] disabled:opacity-50">Colar</button>
                  <button type="button" onClick={() => void handleClipboard(key, "copy")} disabled={saving !== null || clipboardBusy || !drafts[key].content} aria-label={`Copiar ${label}`} className="min-h-11 rounded-lg border border-[#ad9c8b] bg-white px-4 py-2 text-sm font-semibold text-[#3d2b13] hover:bg-[#f1e7df] disabled:opacity-50">Copiar</button>
                  <button type="button" onClick={() => void save(key)} disabled={saving !== null || clipboardBusy || drafts[key].content === messages[key].content} className="min-h-11 rounded-lg bg-[#704a1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#563b17] disabled:cursor-not-allowed disabled:opacity-50">
                    {saving === key ? "Salvando..." : `Salvar ${label.toLocaleLowerCase("pt-BR")}`}
                  </button>
                  {saved === key && <p role="status" className="text-sm text-green-700">Mensagem salva{demoMode ? " na prévia" : ""}.</p>}
                  {drafts[key].content !== messages[key].content && <p className="text-sm text-[#66563f]">Alterações ainda não salvas.</p>}
                </div>
                {clipboardStatus?.kind === key && <p role={clipboardStatus.error ? "alert" : "status"} className={`mt-2 text-sm ${clipboardStatus.error ? "text-red-800" : "text-green-700"}`}>{clipboardStatus.message}</p>}
                {errors[key] && <p role="alert" className="mt-2 text-sm text-red-800">{errors[key]}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
