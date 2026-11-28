import { Container } from "@/components/ui/container";
import { SectionShell } from "@/components/ui/section-shell";
import { care } from "@/data/site-content";

export function CareSection() { return <SectionShell id="cuidados"><Container><div className="grid gap-px bg-brown/15 md:grid-cols-2">{([['Antes da sessão', care.before], ['Depois da sessão', care.after]] as const).map(([title, items]) => <div className="bg-ivory p-7 sm:p-10" key={title}><h3 className="font-display text-4xl">{title}</h3><ul className="mt-7 space-y-4">{items.map(item => <li className="flex gap-3 text-sm leading-6 text-brown/70" key={item}><span aria-hidden className="mt-2 size-1.5 shrink-0 bg-bronze" />{item}</li>)}</ul></div>)}</div><p className="mt-6 text-sm italic text-brown/60">As orientações definitivas devem ser confirmadas pela equipe Bronze Up.</p></Container></SectionShell>; }
