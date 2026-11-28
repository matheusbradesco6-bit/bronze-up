"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

type PodiumClient = { id: string; name: string; days: number; points: number };
type PodiumData = { year: number; clients: PodiumClient[] };
const imagePath = "/images/bronze-up/podio-fidelidade.png";

function drawName(context: CanvasRenderingContext2D, name: string, x: number, y: number, width: number) {
  const characters = Array.from(name.trim().replace(/\s+/g, " "));
  for (let size = 22; size >= 7; size--) {
    context.font = `bold ${size}px Arial, sans-serif`;
    const lines: string[] = [];
    let remaining = characters;
    while (remaining.length) {
      let end = 0;
      while (end < remaining.length && context.measureText(remaining.slice(0, end + 1).join("")).width <= width) end++;
      if (!end) break;
      if (end < remaining.length) {
        const space = remaining.slice(0, end + 1).lastIndexOf(" ");
        if (space > 0) end = space;
      }
      lines.push(remaining.slice(0, end).join("").trim());
      remaining = remaining.slice(end);
      while (remaining[0] === " ") remaining = remaining.slice(1);
    }
    const lineHeight = size * 1.1;
    if (!remaining.length && lines.length * lineHeight <= 42) {
      context.fillStyle = "#39200e";
      context.textAlign = "center";
      context.textBaseline = "middle";
      lines.forEach((line, index) => context.fillText(line, x, y + (index - (lines.length - 1) / 2) * lineHeight));
      return true;
    }
  }
  return false;
}

export default function LoyaltyPodium({ onClose }: { onClose: () => void }) {
  const [data, setData] = useState<PodiumData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [imageError, setImageError] = useState("");
  const [ready, setReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    setData(null);
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel, { once: true });
    const timeout = window.setTimeout(cancel, 15000);
    try {
      const response = await fetch("/api/portal-clientes/fidelidade?period=year", { cache: "no-store", signal: controller.signal });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Não foi possível carregar o pódio.");
        return;
      }
      setData(result);
    } catch (error) {
      if (!signal?.aborted) {
        console.error("Falha ao carregar pódio anual:", error);
        setError(controller.signal.aborted ? "A consulta demorou demais. Tente novamente." : "Não foi possível carregar o pódio. Verifique a conexão.");
      }
    } finally {
      window.clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    setReady(false);
    setImageError("");
    if (!data) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const context = canvasRef.current?.getContext("2d");
      if (!context) {
        setImageError("Não foi possível preparar a imagem neste navegador.");
        return;
      }
      context.setTransform(2, 0, 0, 2, 0, 0);
      context.drawImage(image, 0, 0, 768, 768);
      const positions = [{ x: 381, y: 525, width: 194 }, { x: 134, y: 570, width: 177 }, { x: 632, y: 586, width: 177 }];
      for (let index = 0; index < positions.length; index++) {
        const { x, y, width } = positions[index];
        if (!drawName(context, data.clients[index]?.name || "Sem classificação", x, y, width)) {
          setImageError("Um nome é grande demais para caber na imagem. Não foi possível preparar o download.");
          return;
        }
      }
      setReady(true);
    };
    image.onerror = () => { if (!cancelled) setImageError("Não foi possível carregar a imagem do pódio."); };
    image.src = imagePath;
    return () => { cancelled = true; image.onload = null; image.onerror = null; };
  }, [data]);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas || !data || !ready) return;
    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          setImageError("Não foi possível gerar o arquivo PNG.");
          return;
        }
        try {
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `bronze-up-podio-${data.year}.png`;
          link.click();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
          console.error("Falha ao iniciar download do pódio:", error);
          setImageError("Não foi possível iniciar o download da imagem.");
        }
      }, "image/png");
    } catch (error) {
      console.error("Falha ao gerar imagem do pódio:", error);
      setImageError("Não foi possível gerar o arquivo PNG.");
    }
  }

  return <section aria-labelledby="annual-podium-title" className="mt-6 rounded-xl border border-[#e4d3bd] bg-[#fffaf4] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="annual-podium-title" className="text-lg font-semibold text-[#674717]">Pódio {data?.year ?? "do ano"}</h2>
      <button type="button" onClick={onClose} className="rounded-lg border border-[#d6c6b6] bg-white px-4 py-2 text-sm">Fechar pódio</button>
    </div>
    <p className="mt-2 text-sm text-[#66574b]">Classificação do ano atual, com base nos dias de agendamentos finalizados de todos os serviços. Um dia vale 100 pontos; a presença não é confirmada. Em caso de empate, a ordem é pelo nome.</p>
    <p className="mt-2 text-xs text-[#66574b]">Antes de publicar, confirme que as clientes autorizam a divulgação de seus nomes.</p>
    {loading && <p role="status" className="mt-4 text-sm">Carregando pódio anual...</p>}
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error} <button type="button" onClick={() => void load()} className="underline">Tentar novamente</button></p>}
    {data && <>
      <ol className="mt-4 text-sm">
        {[0, 1, 2].map((index) => <li key={index}>{index + 1}º lugar: {data.clients[index] ? `${data.clients[index].name} — ${data.clients[index].points.toLocaleString("pt-BR")} pontos` : "Sem classificação"}</li>)}
      </ol>
      <canvas ref={canvasRef} width={1536} height={1536} role="img" aria-label={`Imagem do pódio de ${data.year}, com os nomes informados acima`} className="mt-4 h-auto w-full max-w-[768px] rounded-lg" />
      {imageError && <p role="alert" className="mt-3 text-sm text-red-700">{imageError}</p>}
      <button type="button" onClick={download} disabled={!ready || !data.clients.length} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#704a1c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#563811] disabled:cursor-not-allowed disabled:opacity-50"><Download className="size-4" /> Baixar imagem PNG</button>
      {!data.clients.length && <p className="mt-2 text-sm text-[#66574b]">Não há clientes classificadas neste ano para gerar o pódio.</p>}
    </>}
  </section>;
}
