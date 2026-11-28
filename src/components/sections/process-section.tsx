import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { SectionShell } from "@/components/ui/section-shell";
import { processSteps } from "@/data/site-content";

export function ProcessSection() { return <SectionShell tone="dark"><Container><SectionHeading eyebrow="Como funciona" title="Uma jornada simples, cuidadosa e personalizada." className="[&_p:last-child]:text-ivory/60" /><ol className="mt-14 grid gap-px bg-white/15 md:grid-cols-2 lg:grid-cols-4">{processSteps.map((item, i) => <li key={item.title} className="bg-graphite p-7"><span className="text-xs tracking-[.2em] text-bronze">ETAPA 0{i + 1}</span><h3 className="mt-8 font-display text-3xl">{item.title}</h3><p className="mt-4 text-sm leading-6 text-ivory/60">{item.text}</p></li>)}</ol></Container></SectionShell>; }
