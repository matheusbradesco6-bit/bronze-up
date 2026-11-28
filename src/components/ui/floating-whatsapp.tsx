import { WhatsAppIcon } from "@/components/ui/whatsapp-icon";
import { siteConfig } from "@/data/site-content";

export function FloatingWhatsApp() {
  return (
    <a
      href={siteConfig.whatsappUrl}
      target="_blank"
      rel="noreferrer"
      aria-label="Agendar uma sessão pelo WhatsApp"
      className="group fixed bottom-5 right-5 z-[70] grid size-16 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_10px_30px_rgba(0,0,0,.24)] transition-[transform,background-color,box-shadow] duration-300 hover:scale-105 hover:bg-[#20bd5a] hover:shadow-[0_14px_38px_rgba(37,211,102,.38)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#25D366] active:scale-95 sm:bottom-7 sm:right-7 sm:size-[4.5rem]"
    >
      <WhatsAppIcon className="size-9 sm:size-10" />
      <span className="pointer-events-none absolute right-[calc(100%+.75rem)] hidden whitespace-nowrap rounded bg-[#282827] px-3 py-2 text-xs font-semibold text-white opacity-0 shadow-lg transition-opacity duration-300 group-hover:opacity-100 sm:block">
        Agende pelo WhatsApp
      </span>
    </a>
  );
}
