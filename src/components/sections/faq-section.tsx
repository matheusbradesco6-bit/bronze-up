import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { SectionShell } from "@/components/ui/section-shell";
import { faqs } from "@/data/site-content";

export function FaqSection() { return <SectionShell tone="white"><Container className="grid gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-20"><SectionHeading eyebrow="Dúvidas frequentes" title="Tudo o que você precisa saber antes de agendar." /><div className="border-t border-brown/20">{faqs.map((item) => <article className="border-b border-brown/20 py-6" key={item.question}><h3 className="font-display text-2xl">{item.question}</h3><p className="mt-3 text-sm leading-6 text-brown/65">{item.answer}</p></article>)}</div></Container></SectionShell>; }
