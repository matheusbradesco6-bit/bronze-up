import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { siteConfig } from "@/data/site-content";

export function HeroSection() {
  return (
    <section id="inicio" className="relative isolate flex min-h-[64svh] items-center overflow-hidden bg-graphite text-white sm:min-h-[78svh] lg:min-h-[calc(100svh-96px)]">
      <Image
        src="/images/bronze-up/hero-bronze-up-final.png"
        alt="Composição editorial Bronze Up em três painéis com pele bronzeada e produto de proteção solar"
        fill
        priority
        sizes="100vw"
        className="-z-20 object-cover object-center"
      />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(25,20,16,.82)_0%,rgba(36,29,22,.60)_42%,rgba(31,25,20,.22)_76%,rgba(20,17,14,.34)_100%)]" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-36 bg-gradient-to-t from-black/45 to-transparent" />

      <Container className="py-14 sm:py-28">
        <div className="max-w-3xl">
          <h1 className="text-balance font-display text-[clamp(2rem,8vw,5.4rem)] leading-[.95] tracking-[-.035em] drop-shadow-[0_4px_28px_rgba(0,0,0,.48)]">“Mais do que um bronze, uma experiência de cuidado, beleza e confiança.”</h1>
          <div className="mt-8 grid max-w-2xl grid-cols-1 gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-4">
            <Button href="/clinica" variant="ghost" size="large" className="w-full border-white/85 bg-black/10 px-4 text-center text-xs uppercase text-white backdrop-blur-sm hover:border-white hover:bg-white/10 sm:px-6 sm:text-sm">Conheça a clínica</Button>
            <Button href={siteConfig.whatsappUrl} size="large" className="w-full bg-[#c99a5a] px-4 text-center text-xs uppercase shadow-[0_12px_35px_rgba(30,22,14,.32)] hover:bg-bronze-dark sm:px-6 sm:text-sm">Agende a sua sessão</Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
