import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Instagram } from "lucide-react";
import { siteConfig } from "@/data/site-content";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { cn } from "@/lib/utils";

export function Footer() {
  const goldGlossTextClass = "bg-gradient-to-r from-[#bb8240] via-[#fff0a5] to-[#bd8748] bg-clip-text text-[#c59152] text-transparent [-webkit-text-fill-color:transparent]";

  return <footer className="header-champagne-texture border-t border-[#d3c1a4] py-12 text-[#3b2a20]">
    <Container>
      <div className="grid gap-10 md:grid-cols-3 items-start">
        <div><Link href="/" aria-label="Bronze UP — voltar para a homepage"><Image src="/images/bronze-up/bronze-up-logo-maiusculo-exata.png?v=20261210c" alt="Bronze UP — Bronzeamento Artificial" width={1320} height={530} className="h-auto w-56 sm:w-72 lg:w-80 drop-shadow-[0_0_14px_rgba(193,139,45,.25)] -mt-4 sm:-mt-8 cursor-pointer hover:opacity-80 transition-opacity" /></Link><p className={cn("mt-4 max-w-sm text-sm leading-6", goldGlossTextClass)}>MAIS DO QUE UM BRONZE, UMA EXPERIÊNCIA DE CUIDADO, BELEZA E CONFIANÇA.</p></div>
        <div>
          <p className={cn("text-xs font-semibold uppercase tracking-[.2em]", goldGlossTextClass)}>Horário de Funcionamento</p>
          <div className={cn("mt-4 space-y-2 text-sm", goldGlossTextClass)}>
            <p><span className={cn("font-medium", goldGlossTextClass)}>Terça a Sábado:</span> 09:00 - 19:00</p>
            <p><span className={cn("font-medium", goldGlossTextClass)}>Domingos:</span> Fechado</p>
            <p><span className={cn("font-medium", goldGlossTextClass)}>Segunda:</span> Fechado</p>
          </div>
        </div>
        <div>
          <p className={cn("text-xs font-semibold uppercase tracking-[.2em]", goldGlossTextClass)}>Siga Nossas Redes!</p>
          <div className="mt-4 flex gap-4">
            <a href={siteConfig.instagramUrl} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#b7802c] transition hover:bg-[radial-gradient(circle_at_30%_110%,#fdf497_0%,#fdf497_8%,#fd5949_42%,#d6249f_62%,#285AEB_90%)] hover:text-white"><Instagram className="h-5 w-5" /></a>
            <a href={siteConfig.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp" className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#b7802c] transition hover:text-[#25D366]"><WhatsAppIcon className="h-5 w-5" /></a>
          </div>
        </div>
      </div>
      <div className={cn("mt-12 flex flex-col gap-2 border-t border-[#d3c1a4] pt-6 text-xs sm:flex-row sm:justify-between", goldGlossTextClass)}><p>© {new Date().getFullYear()} Bronze UP. Todos os direitos reservados.</p><p>Alguns links e conteúdos são provisórios.</p></div>
    </Container>
  </footer>;
}
