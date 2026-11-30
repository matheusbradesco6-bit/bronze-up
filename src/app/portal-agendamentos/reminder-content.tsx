"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Check } from "lucide-react";

type Props = {
  date: string;
  editing: boolean;
  drafts: RefObject<Record<string, string>>;
  onChanged: () => void;
};

export default function ReminderContent({ date, editing, drafts, onChanged }: Props) {
  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [version, setVersion] = useState(0);
  const [acknowledged, setAcknowledged] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);
  const loadId = useRef(0);
  const currentVersion = useRef(0);
  const acknowledgingRef = useRef(false);
  const topicInputs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const editorRef = useRef<HTMLDivElement>(null);

  const resizeTopics = useCallback(() => {
    topicInputs.current.forEach((input) => {
      if (!input) return;
      input.style.height = "auto";
      input.style.height = `${Math.max(40, input.scrollHeight)}px`;
    });
  }, []);

  useLayoutEffect(() => {
    if (editing && !loading) resizeTopics();
  }, [content, editing, loading, resizeTopics]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editing || loading || !editor) return;
    let previousWidth = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width !== previousWidth) {
        previousWidth = entry.contentRect.width;
        resizeTopics();
      }
    });
    observer.observe(editor);
    return () => observer.disconnect();
  }, [editing, loading, resizeTopics]);

  useEffect(() => {
    const controller = new AbortController();
    const id = ++loadId.current;
    async function load() {
      setLoading(true);
      setError("");
      setSaved(false);
      try {
        const response = await fetch(`/api/portal-lembretes?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível carregar o lembrete.");
        if (typeof result.content !== "string" || !Number.isSafeInteger(result.version) || result.version < 0 || typeof result.acknowledged !== "boolean") throw new Error("Resposta inválida ao carregar o lembrete.");
        if (controller.signal.aborted || id !== loadId.current) return;
        if (drafts.current[date] === result.content) delete drafts.current[date];
        setSavedContent(result.content);
        setContent(drafts.current[date] ?? result.content);
        currentVersion.current = result.version;
        setVersion(result.version);
        setAcknowledged(result.acknowledged);
      } catch (loadError) {
        if (!controller.signal.aborted && id === loadId.current) {
          setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar o lembrete.");
        }
      } finally {
        if (!controller.signal.aborted && id === loadId.current) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [date, editing, reload, drafts]);

  async function save() {
    ++loadId.current;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const response = await fetch("/api/portal-lembretes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, content, version }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar o lembrete.");
      if (!Number.isSafeInteger(result.version) || result.version < 1 || typeof result.acknowledged !== "boolean") throw new Error("Resposta inválida ao salvar o lembrete.");
      ++loadId.current;
      if (drafts.current[date] === content) delete drafts.current[date];
      setSavedContent(content);
      currentVersion.current = result.version;
      setVersion(result.version);
      setAcknowledged(result.acknowledged);
      setLoading(false);
      setSaved(true);
      onChanged();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Não foi possível salvar o lembrete.");
    } finally {
      setSaving(false);
    }
  }

  async function acknowledge() {
    if (acknowledgingRef.current) return;
    acknowledgingRef.current = true;
    setAcknowledging(true);
    setError("");
    try {
      const response = await fetch("/api/portal-lembretes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, version }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível confirmar a leitura.");
      if (result.acknowledged !== true || result.version !== version) throw new Error("Resposta inválida ao confirmar a leitura.");
      onChanged();
      if (currentVersion.current === version) {
        ++loadId.current;
        setLoading(false);
        setAcknowledged(true);
      }
    } catch (acknowledgeError) {
      if (currentVersion.current === version) setError(acknowledgeError instanceof Error ? acknowledgeError.message : "Não foi possível confirmar a leitura.");
    } finally {
      acknowledgingRef.current = false;
      setAcknowledging(false);
    }
  }

  function updateContent(next: string) {
    setContent(next);
    setSaved(false);
    if (next === savedContent) delete drafts.current[date];
    else drafts.current[date] = next;
  }

  function focusTopic(index: number, position: number) {
    requestAnimationFrame(() => {
      const input = topicInputs.current[index];
      input?.focus();
      input?.setSelectionRange(position, position);
    });
  }

  if (loading) return <p role="status" className="mt-10 text-center text-sm text-[#66563f]">Carregando lembrete...</p>;

  const topics = content.split("\n");
  const savedTopics = savedContent.trim() ? savedContent.split("\n") : [];

  return (
    <div className="mt-6 flex flex-1 flex-col">
      {error && <p role="alert" className="mb-3 text-sm text-red-800">{error} <button type="button" onClick={() => setReload((value) => value + 1)} className="underline">Atualizar</button></p>}
      {editing ? (
        <>
          <div ref={editorRef} className="min-h-[320px] flex-1" style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 39px, rgba(125, 108, 66, 0.26) 40px)" }}>
            {topics.map((topic, index) => (
              <div key={index} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-3 size-4 shrink-0 rounded-full border border-[#8b8067]" />
                <textarea
                  ref={(element) => { topicInputs.current[index] = element; }}
                  aria-label={`Recado ${index + 1}`}
                  rows={1}
                  value={topic}
                  onChange={(event) => {
                    const next = [...topics];
                    next[index] = event.target.value;
                    updateContent(next.join("\n"));
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    const start = event.currentTarget.selectionStart;
                    const end = event.currentTarget.selectionEnd;
                    if (event.key === "Enter") {
                      event.preventDefault();
                      const next = [...topics];
                      next.splice(index, 1, topic.slice(0, start), topic.slice(end));
                      updateContent(next.join("\n"));
                      focusTopic(index + 1, 0);
                    } else if (event.key === "Backspace" && start === 0 && end === 0 && index > 0) {
                      event.preventDefault();
                      const next = [...topics];
                      const position = next[index - 1].length;
                      next.splice(index - 1, 2, next[index - 1] + topic);
                      updateContent(next.join("\n"));
                      focusTopic(index - 1, position);
                    }
                  }}
                  disabled={saving || (!!error && version === 0 && !Object.hasOwn(drafts.current, date))}
                  placeholder={index === 0 ? "Escreva um recado..." : ""}
                  className="min-h-10 w-full resize-none overflow-hidden border-0 bg-transparent p-0 text-base leading-[40px] text-black placeholder:text-[#887d63] focus:outline focus:outline-2 focus:outline-[#795019] disabled:opacity-60"
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void save()} disabled={saving || !!error || content.length > 5000 || content === savedContent} className="rounded-md bg-[#704a1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#563b17] disabled:opacity-50">
              {saving ? "Salvando..." : "Salvar lembrete"}
            </button>
            {saved && <p role="status" className="text-sm text-[#42632b]">Lembrete salvo.</p>}
            {content !== savedContent && !saved && <p className="text-sm text-[#66563f]">Alterações ainda não salvas.</p>}
            {content.length > 5000 && <p role="alert" className="text-sm text-red-800">O lembrete pode ter no máximo 5.000 caracteres. Reduza o texto para salvar.</p>}
          </div>
        </>
      ) : !error ? (
        <div className="min-h-[320px] flex-1" style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 39px, rgba(125, 108, 66, 0.26) 40px)" }}>
          {savedTopics.length ? (
            <>
              <ul className="text-base leading-[40px] text-black">
                {savedTopics.map((topic, index) => <li key={index} className="flex min-h-10 items-start gap-2"><span aria-hidden="true" className="mt-3 size-4 shrink-0 rounded-full border border-[#8b8067]" /><span className="min-w-0 whitespace-pre-wrap break-words">{topic}</span></li>)}
              </ul>
              {savedContent.trim() && <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => void acknowledge()} disabled={acknowledging || acknowledged} aria-label="Confirmar leitura do lembrete" className="inline-flex items-center gap-2 rounded-md bg-[#704a1c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#563b17] disabled:opacity-70">
                  <Check className="size-4" aria-hidden="true" /> {acknowledging ? "Confirmando..." : "OK"}
                </button>
                {acknowledged && <span role="status" className="text-sm font-medium text-[#42632b]">Leitura confirmada.</span>}
              </div>}
            </>
          ) : <p className="text-sm leading-[40px] text-[#66563f]">Nenhum lembrete para este dia.</p>}
        </div>
      ) : null}
    </div>
  );
}
