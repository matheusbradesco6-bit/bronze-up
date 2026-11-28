import { Container } from "@/components/ui/container";
import { trustItems } from "@/data/site-content";

export function TrustBar() { return <aside aria-label="Diferenciais Bronze Up" className="border-y border-brown/10 bg-white py-7"><Container><ul className="grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-4">{trustItems.map((item) => <li className="flex items-center gap-3 text-xs font-semibold uppercase leading-5 tracking-[.1em] text-brown/70" key={item}><span aria-hidden="true" className="size-1 shrink-0 bg-bronze" />{item}</li>)}</ul></Container></aside>; }
