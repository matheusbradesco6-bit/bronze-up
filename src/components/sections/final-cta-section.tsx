import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionShell } from "@/components/ui/section-shell";
import { siteConfig } from "@/data/site-content";

export function FinalCtaSection() { return <SectionShell id="contato" tone="dark"><Container className="text-center"><p className="text-xs font-semibold uppercase tracking-[.22em] text-bronze">Seu momento Bronze Up</p><h2 className="mx-auto mt-5 max-w-4xl text-balance font-display text-[clamp(3rem,7vw,6rem)] leading-[.9]">Seu próximo momento de cuidado começa aqui.</h2><p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-ivory/60">Fale com a Bronze Up e descubra a experiência ideal para você.</p><Button href={siteConfig.whatsappUrl} size="large" className="mt-9">Agendar pelo WhatsApp</Button></Container></SectionShell>; }
