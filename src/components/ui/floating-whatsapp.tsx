"use client";

import { useState } from "react";
import { Instagram } from "lucide-react";
import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { siteConfig } from "@/data/site-content";

export function FloatingWhatsApp() {
  const [isWhatsAppExpanded, setIsWhatsAppExpanded] = useState(false);
  const [isInstagramExpanded, setIsInstagramExpanded] = useState(false);

  return (
    <aside
      aria-label="Redes sociais da Bronze UP"
      className="fixed right-0 bottom-16 z-[70] flex flex-col items-end sm:bottom-20"
    >
      <div
        className={`relative mb-1 flex origin-right items-center rounded-l-full bg-[#25D366] text-white shadow-[0_8px_24px_rgba(0,0,0,.20)] transition-[width,transform,box-shadow] duration-300 ${
          isWhatsAppExpanded
            ? "h-14 w-[220px] translate-x-[-0.5rem] hover:w-[230px] hover:shadow-[0_12px_32px_rgba(37,211,102,.38)] sm:h-[60px] sm:w-[240px]"
            : "h-14 w-14 hover:translate-x-[-0.25rem] hover:scale-105 sm:h-[60px] sm:w-[60px]"
        }`}
      >
        <button
          type="button"
          aria-expanded={isWhatsAppExpanded}
          aria-label={
            isWhatsAppExpanded ? "Recolher botão do WhatsApp" : "Expandir botão do WhatsApp"
          }
          onClick={() => setIsWhatsAppExpanded((expanded) => !expanded)}
          className="absolute left-2 z-10 grid size-10 place-items-center rounded-full bg-white text-[#25D366] shadow-sm transition-transform duration-300 hover:scale-105 active:scale-95 sm:left-2 sm:size-11"
        >
          <WhatsAppIcon className="size-7 sm:size-8" />
        </button>

        {isWhatsAppExpanded ? (
          <a
            href={siteConfig.whatsappUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Chamar no WhatsApp"
            className="ml-14 flex h-full w-[calc(100%-3.5rem)] items-center pr-3 text-[1rem] font-medium leading-[1.05] sm:ml-[3.75rem] sm:text-[1.05rem]"
          >
            chamar no
            <br />
            WhatsApp
          </a>
        ) : null}

        {isWhatsAppExpanded ? (
          <span className="absolute left-0 top-0 grid size-6 place-items-center rounded-full border-2 border-white bg-[#ef1f32] text-[0.65rem] font-bold leading-none">1</span>
        ) : null}
      </div>

      <div
        className={`relative mr-[-0.75rem] origin-right rounded-l-full text-white shadow-[0_8px_24px_rgba(0,0,0,.20)] transition-[width,transform,box-shadow] duration-300 ${
          isInstagramExpanded
            ? "h-[68px] w-[190px] translate-x-[-0.5rem] bg-[#d6249f] hover:w-[200px] sm:h-[72px] sm:w-[205px]"
            : "h-[68px] w-[68px] bg-[#d6249f] hover:-translate-x-3 hover:scale-110 sm:h-[72px] sm:w-[72px]"
        }`}
      >
        <button
          type="button"
          aria-expanded={isInstagramExpanded}
          aria-label={isInstagramExpanded ? "Recolher Instagram" : "Expandir Instagram"}
          onClick={() => setIsInstagramExpanded((expanded) => !expanded)}
          className="absolute right-0 grid size-[68px] place-items-center rounded-full bg-[#d6249f] transition-transform duration-300 hover:scale-105 active:scale-95 sm:size-[72px]"
        >
          <Instagram aria-hidden className="size-8 sm:size-9" strokeWidth={2.2} />
        </button>

        {isInstagramExpanded ? (
          <a
            href={siteConfig.instagramUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Abrir Instagram da Bronze UP"
            className="absolute inset-y-0 left-0 flex w-[calc(100%-68px)] items-center justify-center px-3 text-base font-semibold sm:text-lg"
          >
            Instagram
          </a>
        ) : null}
      </div>
    </aside>
  );
}
