import { ImageIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props { label: string; fileName: string; aspectRatio: string; description: string; className?: string; priority?: boolean; }

export function ImagePlaceholder({ label, fileName, aspectRatio, description, className, priority = false }: Props) {
  return (
    <div role="img" aria-label={`${label}. Foto futura: ${description}`} className={cn("placeholder-texture relative isolate flex min-h-64 overflow-hidden border border-brown/10 bg-sand p-6", priority && "shadow-soft", className)}>
      <div className="absolute inset-4 border border-white/50" aria-hidden="true" />
      <div className="relative mt-auto max-w-md bg-ivory/90 p-4 backdrop-blur-sm">
        <ImageIcon aria-hidden="true" className="mb-3 size-4 text-bronze-dark" strokeWidth={1.5} />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brown">{label}</p>
        <p className="mt-2 text-xs text-brown/65"><span className="font-semibold">{fileName}</span> · {aspectRatio}</p>
        <p className="mt-2 text-xs leading-5 text-brown/65">{description}</p>
      </div>
    </div>
  );
}
