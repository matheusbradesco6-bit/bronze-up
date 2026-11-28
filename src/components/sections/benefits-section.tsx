import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { SectionShell } from "@/components/ui/section-shell";
import { benefits } from "@/data/site-content";

export function BenefitsSection() { return <SectionShell tone="sand"><Container><SectionHeading eyebrow="Benefícios do bronzeamento artificial" title="Beleza, confiança e praticidade para o seu momento." description="Uma experiência personalizada para valorizar a sua beleza com naturalidade e cuidado." /><div className="mt-14 grid gap-px bg-brown/15 sm:grid-cols-2 lg:grid-cols-5">{benefits.map((item, i) => <article key={item.title} className="bg-sand py-7 pr-7 sm:p-7"><span className="font-display text-3xl text-bronze">0{i + 1}</span><h3 className="mt-8 font-display text-3xl leading-none">{item.title}</h3><p className="mt-4 text-sm leading-6 text-brown/65">{item.text}</p></article>)}</div></Container></SectionShell>; }
