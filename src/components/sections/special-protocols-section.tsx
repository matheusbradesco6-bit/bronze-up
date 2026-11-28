import Image from "next/image";
import { Container } from "@/components/ui/container";
import { MediaMotion } from "@/components/motion/media-motion";

type Protocol = {
  name: string;
  lines: string[];
  image: string;
  badge: string;
  summary: string;
  duration: string;
  items: string[];
  isPlaceholder?: boolean;
  isSpecial?: boolean;
};

const protocols: Protocol[] = [
  {
    name: "UP BASIC",
    lines: ["UP", "BASIC"],
    image: "/images/bronze-up/protocol-up-basic-nova.png",
    badge: "PROTOCOLO",
    summary: "Um protocolo de bronzeamento com foco na tonalidade e na aparência da pele.",
    duration: "30",
    items: ["1 Ativador", "Aplicação do biquíni", "Protocolo UP Basic"],
  },
  {
    name: "UP NEON",
    lines: ["UP", "NEON"],
    image: "/images/bronze-up/protocol-up-neon.png",
    badge: "PROTOCOLO",
    summary: "Um protocolo de bronzeamento voltado à valorização da tonalidade natural da pele.",
    duration: "40",
    items: ["2 Ativadores", "Aplicação do biquíni", "Protocolo UP Neon"],
  },
  {
    name: "UP PHOTON",
    lines: ["UP", "PHOTON"],
    image: "/images/bronze-up/protocol-up-photon-nova.png",
    badge: "PROTOCOLO",
    summary: "Tecnologia e sofisticação em um protocolo exclusivo de duas etapas, com ativadores premium cuidadosamente selecionados para valorizar o seu bronzeado.",
    duration: "50",
    items: ["2 Ativadores", "Aplicação do biquíni", "Protocolo UP PHOTON"],
  },
  {
    name: "UP GOLD",
    lines: ["UP", "GOLD"],
    image: "/images/bronze-up/protocol-up-gold-photo.png",
    badge: "PROTOCOLO",
    summary: "Um verdadeiro ritual de beleza. Esfoliação para renovar a aparência da pele, Banho de Lua para iluminar os pelos e ativadores premium para uma experiência de bronzeamento ainda mais sofisticada.",
    duration: "60",
    items: ["2 Ativadores", "Esfoliação", "Banho de lua"],
    isSpecial: true,
  },
  {
    name: "BANHO DE LUA",
    lines: ["BANHO", "DE", "LUA"],
    image: "/images/bronze-up/protocol-banho-de-lua-nova.png",
    badge: "PROTOCOLO",
    summary: "O segredo de uma pele com aparência radiante! Pelos dourados, luminosidade e aquele toque especial que valoriza ainda mais o seu bronze.",
    duration: "",
    items: [],
  },
];

export function SpecialProtocolsSection() {
  return (
    <section id="protocolos-especiais" className="bg-white py-16 sm:py-20 lg:py-24">
      <Container>
        <MediaMotion>
          <h2 className="text-center font-display text-[clamp(2.5rem,5vw,4.8rem)] font-light uppercase tracking-[.04em] text-[#292929]">
            PROTOCOLOS <span className="text-[#c7973f]">ESPECIAIS <span translate="no" className="notranslate">UP</span></span>
          </h2>
        </MediaMotion>

        <div className="mt-12 grid gap-12 md:grid-cols-3 md:gap-8 lg:mt-16 lg:gap-14">
          {protocols.map((protocol, index) => (
            <MediaMotion key={`${protocol.name}-${index}`} delay={index * 0.1}>
              <article className={`flex h-full flex-col text-center ${protocol.isSpecial ? "relative" : ""}`}>
                <div className={`group relative aspect-[6/5] overflow-hidden border-2 bg-white ${protocol.isSpecial ? "border-[#b7802c] shadow-[0_20px_40px_-24px_rgba(183,128,44,.65)]" : "border-[#d4af37]"}`}>
                  {protocol.isSpecial ? (
                    <div className="absolute left-0 top-0 z-20 bg-gradient-to-r from-[#9f6716] via-[#d6a145] to-[#f2cd78] px-4 py-1.5 text-[0.72rem] font-bold uppercase tracking-[0.14em] text-white shadow-[0_8px_20px_rgba(159,103,22,.35)]">
                      ESPECIAL
                    </div>
                  ) : null}
                  {protocol.isPlaceholder ? (
                    <div
                      aria-label="Espaco reservado para imagem do protocolo"
                      className="absolute inset-y-0 right-0 flex w-[62%] items-center justify-center border-l-2 border-dashed border-[#d4af37] bg-[repeating-linear-gradient(45deg,#fff_0px,#fff_10px,#f8f1df_10px,#f8f1df_20px)]"
                    >
                      <span className="px-3 text-center text-[0.78rem] font-semibold uppercase tracking-[0.08em] text-[#ad7f2f]">
                        Espaco para imagem
                      </span>
                    </div>
                  ) : (
                    <div className="absolute inset-y-0 right-0 w-[62%] overflow-hidden">
                      <Image
                        src={protocol.image}
                        alt={`Protocolo Bronze Up ${protocol.name}`}
                        fill
                        sizes="(min-width: 768px) 21vw, 62vw"
                        className={`object-cover ${protocol.name === "UP GOLD" ? "object-[center_78%]" : "object-center"} transition-transform duration-700 ease-out group-hover:scale-[1.02]`}
                      />
                    </div>
                  )}
                  <h3 aria-label={protocol.name} translate="no" className="notranslate absolute inset-y-0 left-0 flex w-[38%] flex-col items-center justify-center bg-white px-1 font-sans text-[clamp(0.85rem,2vw,1.65rem)] font-bold uppercase leading-[1.05] tracking-[-.03em]">
                    {protocol.lines.map((line, lineIndex) => (
                      <span
                        key={`${protocol.name}-${line}-${lineIndex}`}
                        aria-hidden="true"
                        className="inline-block whitespace-nowrap bg-gradient-to-r from-[#bb8240] via-[#fff0a5] to-[#bd8748] bg-clip-text text-[#c7973f] text-transparent [-webkit-text-fill-color:transparent]"
                      >
                        {line}
                      </span>
                    ))}
                  </h3>
                </div>

                <p className="mx-auto mt-4 flex min-h-[8.2rem] max-w-[340px] items-center justify-center px-1 text-balance text-[0.98rem] leading-[1.55] text-[#545454] sm:min-h-[8.6rem] sm:text-[1.05rem] sm:leading-[1.6]">
                  {protocol.summary}
                </p>

                <div className="mx-auto mt-5 flex max-w-[290px] items-center gap-4 text-[#c7973f]">
                  <div className="h-px flex-1 bg-[#d9bf84]" />
                  <span className="text-lg leading-none">✦</span>
                  <div className="h-px flex-1 bg-[#d9bf84]" />
                </div>

                {protocol.duration ? (
                <div className="mt-4 flex items-end justify-center gap-3 text-[#c7973f]">
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="mb-1 h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  <div className="flex items-end gap-2">
                    <span className="font-display text-[3.3rem] leading-none">{protocol.duration}</span>
                    <span className="pb-2 text-[1.05rem] uppercase tracking-[.08em]">MINUTOS</span>
                  </div>
                </div>
                ) : null}

                <ul className="mx-auto mt-5 max-w-[290px] space-y-3 text-left text-[1rem] leading-7 text-[#4f4f4f]">
                  {protocol.items.map((item) => (
                    <li key={`${protocol.name}-${item}`} className="flex items-start gap-3">
                      <span className="mt-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c7973f] text-[0.72rem] font-semibold text-white">
                        ✓
                      </span>
                      <span translate="no" className="notranslate">{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </MediaMotion>
          ))}
        </div>
      </Container>
    </section>
  );
}
