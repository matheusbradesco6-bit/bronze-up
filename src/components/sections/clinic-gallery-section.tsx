import Image from "next/image";
import { Container } from "@/components/ui/container";

export function ClinicGallerySection() {
  type ReservedMedia =
    | { kind: "image"; src: string; alt: string; width: number; height: number }
    | { kind: "video"; src: string; title: string };

  const mainImage = {
    src: "/images/bronze-up/clinica-recepção-novo.jpeg",
    alt: "Recepção da clínica Bronze Up",
    width: 960,
    height: 1280,
  };

  const reservedImages: Record<number, ReservedMedia> = {
    1: {
      kind: "image",
      src: "/images/bronze-up/space-treatment-room.jpeg",
      alt: "Máquina de bronzeamento Bronze Up",
      width: 2340,
      height: 4160,
    },
    2: {
      kind: "image",
      src: "/images/bronze-up/clinica-espaco-2.jpeg",
      alt: "Ambiente interno da clínica Bronze Up",
      width: 720,
      height: 1280,
    },
    3: {
      kind: "image",
      src: "/images/bronze-up/clinica-cantinho-cafe.jpeg",
      alt: "Cantinho do cafe da clínica Bronze Up",
      width: 1200,
      height: 1600,
    },
    4: {
      kind: "video",
      src: "/images/bronze-up/clinica-espaco-4.mp4",
      title: "Tour da clínica Bronze Up - espaço 4",
    },
    5: {
      kind: "video",
      src: "/images/bronze-up/clinica-espaco-5.mp4",
      title: "Tour da clínica Bronze Up",
    },
    6: {
      kind: "video",
      src: "/images/bronze-up/clinica-espaco-6.mp4",
      title: "Tour da clínica Bronze Up - espaço 6",
    },
  };

  const topReservedSlots = [1, 2, 3];
  const bottomReservedSlots = [4, 5, 6];

  return (
    <section className="bg-[#f3f1ed] py-12 lg:py-20">
      <Container>
        <div className="mb-8 overflow-hidden rounded-xl border-2 border-[#c89b3c] shadow-[0_0_0_1px_rgba(255,225,163,.2),0_14px_36px_rgba(0,0,0,.45)] lg:mb-10">
          <Image
            src={mainImage.src}
            alt={mainImage.alt}
            width={mainImage.width}
            height={mainImage.height}
            className="block h-auto w-full object-contain object-center"
            priority
            sizes="(max-width: 768px) 100vw, 90vw"
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {topReservedSlots.map((slot) => {
            const image = reservedImages[slot];

            return (
            <div
              key={slot}
              className={`group relative self-start overflow-hidden rounded-xl border-2 border-[#c89b3c] shadow-[0_0_0_1px_rgba(255,225,163,.16),0_10px_28px_rgba(0,0,0,.35)] transition-all duration-300 ${image ? "hover:z-10 hover:scale-[1.08] hover:border-[3px] hover:border-[#ddb86c] hover:shadow-[0_0_0_1px_rgba(255,225,163,.28),0_20px_44px_rgba(0,0,0,.52)]" : "hover:scale-[1.01]"}`}
            >
              {image ? (
                <div className="relative w-full">
                  {image.kind === "image" ? (
                    <div className="relative aspect-[9/16] w-full overflow-hidden">
                      <Image
                        src={image.src}
                        alt={image.alt}
                        fill
                        className="bg-[#111] object-contain object-center transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      />
                    </div>
                  ) : (
                    <video
                      src={image.src}
                      title={image.title}
                      controls
                      playsInline
                      preload="metadata"
                      className="block h-auto w-full"
                    />
                  )}
                </div>
              ) : (
                <div className="flex h-56 w-full items-center justify-center bg-[#151515] sm:h-64 lg:h-72">
                  <p className="px-4 text-center text-sm uppercase tracking-[0.12em] text-[#d9bb74]/80">
                    Espaco reservado para nova imagem {slot}
                  </p>
                </div>
              )}
            </div>
          );
          })}
        </div>

        <div className="mt-4 grid grid-cols-1 items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {bottomReservedSlots.map((slot) => {
            const image = reservedImages[slot];

            return (
            <div
              key={slot}
              className={`group relative self-start overflow-hidden rounded-xl border-2 border-dashed border-[#c89b3c] bg-[#151515] shadow-[0_0_0_1px_rgba(255,225,163,.12),0_10px_28px_rgba(0,0,0,.28)] transition-all duration-300 ${image ? "hover:z-10 hover:scale-[1.08] hover:border-[3px] hover:border-[#ddb86c] hover:shadow-[0_0_0_1px_rgba(255,225,163,.28),0_20px_44px_rgba(0,0,0,.52)]" : "hover:scale-[1.01]"}`}
            >
              {image ? (
                <div className="relative w-full">
                  {image.kind === "image" ? (
                    <Image
                      src={image.src}
                      alt={image.alt}
                      width={image.width}
                      height={image.height}
                      className="block h-auto w-full bg-[#111] object-contain object-center transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  ) : (
                    <video
                      src={image.src}
                      title={image.title}
                      controls
                      playsInline
                      preload="metadata"
                      className="block h-auto w-full"
                    />
                  )}
                </div>
              ) : (
                <div className="flex h-56 w-full items-center justify-center sm:h-64 lg:h-72">
                  <p className="px-4 text-center text-sm uppercase tracking-[0.12em] text-[#d9bb74]/80">
                    Espaco reservado para nova imagem {slot}
                  </p>
                </div>
              )}
            </div>
          );
          })}
        </div>
      </Container>
    </section>
  );
}
