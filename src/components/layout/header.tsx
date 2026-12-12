"use client";

import Image from "next/image";
import Link from "next/link";
import { Instagram, Menu } from "lucide-react";
import { useScroll, useMotionValueEvent } from "framer-motion";
import { useState } from "react";
import { Container } from "@/components/ui/container";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { siteConfig } from "@/data/site-content";
import { navigation } from "@/data/site-navigation";
import { cn } from "@/lib/utils";

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  const { scrollY } = useScroll();
  const goldGlossTextClass = "bg-gradient-to-r from-[#bb8240] via-[#fff0a5] to-[#bd8748] bg-clip-text text-[#c59152] text-transparent [-webkit-text-fill-color:transparent]";

  useMotionValueEvent(scrollY, "change", (latest) => setScrolled(latest > 8));

  return (
    <header className={cn("header-champagne-texture sticky top-0 z-50 border-b transition-[border-color,box-shadow] duration-300", scrolled ? "border-white/10 shadow-[0_12px_40px_rgba(0,0,0,.28)]" : "border-white/5")}>
      <Container className={cn("relative flex items-center gap-3 transition-[min-height,padding] duration-300 sm:gap-6", scrolled ? "min-h-12 py-1" : "min-h-20 py-2 sm:min-h-24 sm:py-3")}>
        <Link href="/" aria-label="Bronze UP — homepage" className="shrink-0">
          <Image src="/images/bronze-up/bronze-up-logo-maiusculo-exata.png?v=20261210c" alt="Bronze UP — Bronzeamento Artificial" width={1320} height={530} priority className={cn("h-auto drop-shadow-[0_0_12px_rgba(193,139,45,.32)] transition-[width] duration-300", scrolled ? "w-20 min-[375px]:w-24 sm:w-28 md:w-32 xl:w-36" : "w-20 min-[375px]:w-36 sm:w-44 md:w-52 lg:w-72 xl:w-80")} />
        </Link>

        <nav aria-label="Navegação principal" translate="no" className="notranslate hidden min-w-0 flex-1 justify-center xl:flex">
          <ul className="flex items-center gap-3 lg:gap-5 xl:gap-4">
            <li>
              <Link
                href="/"
                className="rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-4 py-1 text-xs font-semibold uppercase tracking-[.06em] text-[#2a1a06] shadow-[0_8px_22px_rgba(183,126,47,.35)] transition-all duration-300 hover:brightness-105 lg:text-sm"
              >
                HOME
              </Link>
            </li>
                  {navigation.map((item) => <li key={item.href}><a className={cn("whitespace-nowrap text-xs font-medium uppercase tracking-[.02em] transition-all duration-300 hover:brightness-125 lg:text-sm lg:tracking-[.03em]", goldGlossTextClass)} href={item.href}>{item.label}</a></li>)}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-2 xl:flex xl:gap-3">
          <a href={siteConfig.instagramUrl} aria-label="Instagram da Bronze Up" className="grid size-11 place-items-center rounded-full text-bronze transition-all duration-300 hover:bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fdf497_8%,#fd5949_42%,#d6249f_62%,#285AEB_90%)] hover:text-white active:scale-95 active:bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fdf497_8%,#fd5949_42%,#d6249f_62%,#285AEB_90%)] active:text-white"><Instagram aria-hidden className="size-5" /></a>
          <a href={siteConfig.whatsappUrl} aria-label="WhatsApp da Bronze Up" className="grid size-11 place-items-center text-bronze transition-all duration-300 hover:text-[#25D366] active:scale-95"><WhatsAppIcon className="size-6" /></a>
          <Link href="/acesso-portal" className="rounded-full border border-[#d0a253] px-3 py-2 text-[11px] font-semibold uppercase text-[#f3d283] hover:bg-white/10">Portal</Link>
          <Link href="/administracao" className="rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-3 py-2 text-[11px] font-semibold uppercase tracking-[.06em] text-[#2a1a06] shadow-[0_8px_22px_rgba(183,126,47,.28)] transition-all duration-300 hover:brightness-105 lg:px-4 lg:text-xs">
            Entrar
          </Link>
        </div>

        <div className="ml-auto flex items-center xl:hidden">
          <a href={siteConfig.instagramUrl} aria-label="Instagram da Bronze Up" className="hidden size-9 place-items-center rounded-full text-bronze transition-all duration-300 hover:bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fdf497_8%,#fd5949_42%,#d6249f_62%,#285AEB_90%)] hover:text-white active:scale-95 active:bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fdf497_8%,#fd5949_42%,#d6249f_62%,#285AEB_90%)] active:text-white sm:grid"><Instagram aria-hidden className="size-5" /></a>
          <a href={siteConfig.whatsappUrl} aria-label="WhatsApp da Bronze Up" className="hidden size-9 place-items-center text-bronze transition-all duration-300 hover:text-[#25D366] active:scale-95 sm:grid"><WhatsAppIcon className="size-5" /></a>
          <Link href="/acesso-portal" className="rounded-full border border-[#d0a253] px-2 py-1.5 text-[10px] font-semibold uppercase text-[#f3d283]">Portal</Link>
          <Link href="/administracao" className="ml-1 rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[.06em] text-[#2a1a06] shadow-[0_8px_22px_rgba(183,126,47,.24)] transition-all duration-300 hover:brightness-105">
            Entrar
          </Link>
          <details className="group ml-1">
            <summary aria-label="Abrir menu" className="grid size-10 cursor-pointer list-none place-items-center border border-white/15 text-bronze marker:hidden"><Menu aria-hidden className="size-5" /></summary>
            <div className="absolute left-3 right-3 top-[calc(100%+1px)] border border-white/10 bg-graphite p-4 text-white shadow-[0_24px_60px_rgba(0,0,0,.35)] sm:left-auto sm:w-80 sm:p-5">
              <nav aria-label="Navegação mobile" translate="no" className="notranslate">
                <ul className="divide-y divide-white/10">
                  <li>
                    <Link className="mb-3 block rounded-full border border-[#d0a253] bg-gradient-to-r from-[#b67d33] via-[#f3d283] to-[#b67d33] px-4 py-2 text-center text-sm font-semibold uppercase tracking-[.08em] text-[#2a1a06]" href="/">
                      HOME
                    </Link>
                  </li>
                  {navigation.map((item) => <li key={item.href}><a className={cn("block py-3 text-sm font-semibold uppercase tracking-[.04em] transition-all duration-300 hover:brightness-125", goldGlossTextClass)} href={item.href}>{item.label}</a></li>)}
                  <li className="flex items-center justify-center gap-4 pt-3 sm:hidden">
                    <a href={siteConfig.instagramUrl} aria-label="Instagram da Bronze Up" className="grid size-10 place-items-center text-bronze"><Instagram aria-hidden className="size-5" /></a>
                    <a href={siteConfig.whatsappUrl} aria-label="WhatsApp da Bronze Up" className="grid size-10 place-items-center text-bronze"><WhatsAppIcon className="size-5" /></a>
                  </li>
                </ul>
              </nav>
            </div>
          </details>
        </div>
      </Container>
    </header>
  );
}
