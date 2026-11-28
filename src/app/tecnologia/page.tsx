import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { Container } from "@/components/ui/container";
import { MediaMotion } from "@/components/motion/media-motion";
import { TenSecondVideo } from "@/components/ui/ten-second-video";

export const metadata = {
  title: "Tecnologia Bronze Up | São Domingos, SP",
  description: "Conheça a tecnologia de bronzeamento da Bronze Up.",
};

export default function TecnologiaPage() {
  return (
    <>
      <Header />
      <main className="bg-[#f8f5f0] py-12 sm:py-16 lg:py-24">
        <Container>
          <MediaMotion>
            <h1 className="text-center font-display text-[clamp(1.9rem,7.2vw,4.2rem)] font-light uppercase tracking-[.05em] text-[#2f2f2f]">
              TECNOLOGIA <span className="text-[#c7973f]">BRONZE UP</span>
            </h1>
            <p className="mx-auto mt-4 max-w-3xl px-2 text-center text-[0.98rem] leading-7 text-[#5a5a5a] sm:mt-5 sm:text-[1.08rem]">
              Conheca a cabine que eleva o padrao de qualidade, conforto e performance em cada sessao.
            </p>
          </MediaMotion>

          <div className="mt-12 grid gap-8 lg:mt-16 lg:grid-cols-12 lg:items-start lg:gap-8 xl:gap-10">
            <MediaMotion className="lg:col-span-4">
              <article className="h-full rounded-md border border-[#d8bf8a] bg-white/80 p-6 shadow-[0_10px_30px_rgba(0,0,0,.06)] sm:p-8">
                <h2 className="text-[1.05rem] font-semibold leading-7 text-[#b8892d] sm:text-[1.15rem]">
                  Tecnologia que transforma sua experiencia
                </h2>
                <p className="mt-4 text-[1rem] leading-7 text-[#4f4f4f] sm:text-[1.05rem]">
                  Na Bronze Up, utilizamos a exclusiva <strong>FIORINI LUSH</strong>, uma cabine de bronzeamento artificial desenvolvida para proporcionar conforto, desempenho e uma experiencia diferenciada em cada sessao.
                </p>
                <p className="mt-4 text-[1rem] leading-7 text-[#4f4f4f] sm:text-[1.05rem]">
                  Com design sofisticado na cor <strong>Off White</strong>, acabamento em acrilico dourado e capacidade para <strong>duas pessoas</strong>, a cabine oferece um ambiente moderno e acolhedor. Equipada com <strong>20 lampadas de alta performance</strong>, ventilacao integrada e assistente de voz Alexa, ela proporciona uma sessao confortavel, uniforme e agradavel do inicio ao fim.
                </p>
              </article>
            </MediaMotion>

            <MediaMotion delay={0.08} className="order-first lg:order-none lg:col-span-4 lg:sticky lg:top-28">
              <div className="mx-auto flex w-full max-w-[360px] items-center justify-center border-2 border-[#d4af37] bg-white p-3 shadow-[0_14px_34px_rgba(123,83,21,.14)] sm:max-w-[460px] sm:p-4 lg:max-w-[520px] lg:p-5">
                <TenSecondVideo
                  src="/images/bronze-up/tecnologia-maquina.mp4"
                  maxSeconds={10}
                  className="aspect-[3/4] w-full max-w-[332px] object-cover sm:max-w-[390px] lg:max-w-[410px]"
                />
              </div>
            </MediaMotion>

            <MediaMotion delay={0.16} className="lg:col-span-4">
              <article className="h-full rounded-md border border-[#d8bf8a] bg-white/80 p-6 shadow-[0_10px_30px_rgba(0,0,0,.06)] sm:p-8">
                <h2 className="text-[0.8rem] font-semibold uppercase tracking-[.14em] text-[#b8892d]">ALTA PERFORMANCE</h2>
                <p className="mt-4 text-[1rem] leading-7 text-[#4f4f4f] sm:text-[1.05rem]">
                  A combinação entre tecnologia avançada e alta performance favorece um bronze homogêneo, destacando marquinhas definidas e um acabamento impecável.
                </p>
                <p className="mt-4 text-[1rem] leading-7 text-[#4f4f4f] sm:text-[1.05rem]">
                  Na Bronze Up, investimos em tecnologia para oferecer resultados consistentes, conforto em cada sessão e uma experiência que reflete o nosso compromisso com a excelência.
                </p>
              </article>
            </MediaMotion>
          </div>
        </Container>
      </main>
      <Footer />
    </>
  );
}
