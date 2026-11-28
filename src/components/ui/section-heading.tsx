import { cn } from "@/lib/utils";

interface Props { eyebrow?: string; title: string; description?: string; align?: "left" | "center"; className?: string; maxWidth?: string; }

export function SectionHeading({ eyebrow, title, description, align = "left", className, maxWidth = "max-w-2xl" }: Props) {
  return (
    <div className={cn(maxWidth, align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-bronze-dark">{eyebrow}</p>}
      <h2 className="text-balance font-display text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.95] tracking-[-0.025em]">{title}</h2>
      {description && <p className="mt-6 text-base leading-7 text-brown/70 sm:text-lg">{description}</p>}
    </div>
  );
}
