import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Container } from "@/components/ui/container";
import { FloatingWhatsApp } from "@/components/ui/floating-whatsapp";
import { HeroSection } from "@/components/sections/hero-section";
import { LocationSection } from "@/components/sections/location-section";
import { MediaMotion } from "@/components/motion/media-motion";
import { SpecialProtocolsSection } from "@/components/sections/special-protocols-section";
import { GalleryMarqueeSection } from "@/components/sections/gallery-marquee-section";
import { TestimonialsSection } from "@/components/sections/testimonials-section";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <HeroSection />
        <SpecialProtocolsSection />
        <GalleryMarqueeSection />

        <section id="video-destaque" className="header-texture">
          <Container>
            <div className="grid items-start gap-8 py-10 lg:grid-cols-[.9fr_.95fr_.9fr] lg:gap-10 lg:py-16">
              <MediaMotion>
                <div className="max-w-md pt-2">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[.32em] text-[#f0d48a] sm:text-[0.78rem]">Um novo conceito</p>
                  <h2 className="mt-4 text-balance font-display text-[clamp(1.95rem,3.3vw,3.6rem)] leading-[.95] tracking-[-.04em] text-white drop-shadow-[0_3px_10px_rgba(0,0,0,.35)]">EM BRONZEAMENTO</h2>
                  <div className="mt-4 h-px w-20 bg-[#f0d48a]" />
                  <p className="mt-6 text-pretty text-[0.95rem] leading-7 text-[#f5dfab] sm:text-[1rem]">A BRONZE UP nasceu para oferecer às mulheres uma clínica exclusiva, unindo conforto, tecnologia e excelência em cada atendimento.</p>
                  <p className="mt-4 text-pretty text-[0.95rem] leading-7 text-[#f5dfab] sm:text-[1rem]">Cada detalhe foi pensado para proporcionar uma experiência segura, agradável e resultados impecáveis.</p>
                </div>
              </MediaMotion>

              <MediaMotion delay={0.08} className="flex justify-center lg:justify-center lg:pt-2">
                <div className="w-full max-w-[210px] sm:max-w-[250px] lg:max-w-[300px]">
                  <div className="overflow-hidden border border-white/20 bg-black shadow-[0_18px_55px_rgba(0,0,0,.35)]">
                    <video className="aspect-[9/16] h-full w-full object-contain" controls playsInline preload="metadata">
                      <source src="/images/bronze-up/video-homepage-com-som.mp4?v=1" type="video/mp4" />
                      Seu navegador não suporta vídeo.
                    </video>
                  </div>
                </div>
              </MediaMotion>

              <MediaMotion delay={0.16}>
                <div className="max-w-md pt-2 lg:ml-auto">
                  <p className="text-[0.72rem] font-semibold uppercase tracking-[.32em] text-[#f0d48a] sm:text-[0.78rem]">O NOVO PADRÃO DE BELEZA</p>
                    <h3 className="mt-4 text-balance font-display text-[clamp(1.7rem,2.8vw,3rem)] leading-[1] tracking-[-.03em] text-white drop-shadow-[0_3px_10px_rgba(0,0,0,.3)]">VOCÊ MERECE O MELHOR</h3>
                   <div className="mt-5 h-px w-20 bg-[#f0d48a]" />
                  <ul className="mt-6 space-y-3 text-[0.95rem] leading-7 text-[#f5dfab] sm:text-[1rem]">
                    <li>✓ Ambiente sofisticado</li>
                    <li>✓ Tecnologia de ponta</li>
                    <li>✓ Atendimento exclusivo</li>
                    <li>✓ Espaço climatizado</li>
                    <li>✓ Experiência única</li>
                  </ul>
                </div>
              </MediaMotion>
            </div>
          </Container>
        </section>

        <section id="espaco" className="relative h-[105vh] bg-[#111111] sm:h-[120vh] lg:h-[135vh]">
          <div className="sticky top-0 h-screen overflow-hidden">
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat md:bg-fixed"
              style={{ backgroundImage: "url('/images/bronze-up/clinica-espaco.jpeg')" }}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,10,3,.26)_0%,rgba(15,10,3,.12)_30%,rgba(15,10,3,.36)_100%)]"
            />

            <div className="relative flex h-full items-center justify-center px-4 text-center sm:px-6">
              <MediaMotion>
                <div className="max-w-3xl text-white">
                  <h2 className="font-display text-[clamp(2.2rem,4vw,4.3rem)] font-light uppercase tracking-[.06em] text-white drop-shadow-[0_6px_24px_rgba(0,0,0,.28)]">
                    A CLINICA BRONZE UP
                  </h2>
                  <p className="mx-auto mt-5 max-w-2xl text-pretty text-[1.02rem] leading-8 text-white/92 sm:text-[1.12rem]">
                    Um ambiente sofisticado, pensado para oferecer conforto, exclusividade e uma experiencia de bronzeamento unica do inicio ao fim.
                  </p>
                  <a
                    href="/clinica"
                    className="mt-8 inline-flex min-h-12 items-center justify-center border-2 border-white/90 px-6 text-[0.8rem] font-medium uppercase tracking-[.1em] text-white transition hover:bg-white hover:text-[#7b5315] sm:px-8 sm:text-[0.9rem] sm:tracking-[.12em]"
                  >
                    Conheca a clinica
                  </a>
                </div>
              </MediaMotion>
            </div>
          </div>
        </section>

        <TestimonialsSection />
        <LocationSection />
      </main>
      <Footer />
      <FloatingWhatsApp />
    </>
  );
}
