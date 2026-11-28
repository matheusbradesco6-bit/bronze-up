"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

interface GalleryImage {
  kind?: "image" | "placeholder";
  src: string;
  alt: string;
  fit?: "contain";
}

const images: GalleryImage[] = [
  { src: "/images/bronze-up/protocol-up-gold.png", alt: "Protocolo Up Photon" },
  { src: "/images/bronze-up/galeria-imagem-1.png", alt: "Imagem 1 da galeria Bronze Up" },
  { src: "/images/bronze-up/protocol-gloss.png", alt: "Protocolo Up Basic" },
  { src: "/images/bronze-up/resultado-novo-02.png", alt: "Resultado Bronze Up 2" },
  { src: "/images/bronze-up/resultado-galeria-01.png", alt: "Cliente na clínica Bronze Up" },
  { src: "/images/bronze-up/resultado-galeria-02.png", alt: "Resultado de bronzeamento nas costas" },
  { src: "/images/bronze-up/resultado-galeria-03.png", alt: "Resultado de bronzeamento com marcas nas costas" },
  { src: "/images/bronze-up/resultado-galeria-04.png", alt: "Resultado de bronzeamento no ombro" },
  { src: "/images/bronze-up/resultado-galeria-05.png", alt: "Resultado de bronzeamento com marcas na pele", fit: "contain" },
  { src: "/images/bronze-up/resultado-galeria-06.png", alt: "Resultado de bronzeamento com marcas de biquíni" },
];

export function GalleryMarqueeSection() {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const pauseAutoScrollRef = useRef(false);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let frameId = 0;
    let direction = 1;
    let isVisible = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.35 },
    );

    const animate = () => {
      if (wrapper && isVisible && !pauseAutoScrollRef.current && window.innerWidth >= 768) {
        const maxScroll = wrapper.scrollWidth - wrapper.clientWidth;

        if (maxScroll > 0) {
          const nextScrollLeft = wrapper.scrollLeft + direction * 0.65;

          if (nextScrollLeft >= maxScroll) {
            wrapper.scrollLeft = maxScroll;
            direction = -1;
          } else if (nextScrollLeft <= 0) {
            wrapper.scrollLeft = 0;
            direction = 1;
          } else {
            wrapper.scrollLeft = nextScrollLeft;
          }
        }
      }

      frameId = window.requestAnimationFrame(animate);
    };

    observer.observe(wrapper);
    frameId = window.requestAnimationFrame(animate);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <section aria-label="Galeria Bronze Up" className="gallery-marquee-section">
      <div className="gallery-divider" />
      <p className="mx-auto mb-6 w-fit rounded-full border border-[#d6ad52] bg-white/92 px-6 py-2 text-center text-[0.88rem] font-bold uppercase tracking-[0.12em] text-[#9a670b] shadow-[0_10px_24px_rgba(159,111,22,.18)] sm:mb-7 sm:text-[1rem]">
        ✦ RESULTADOS ✦
      </p>

      <div
        ref={wrapperRef}
        className="gallery-marquee-wrapper"
        onMouseEnter={() => {
          pauseAutoScrollRef.current = true;
        }}
        onMouseLeave={() => {
          pauseAutoScrollRef.current = false;
        }}
      >
        <div className="gallery-marquee-track">
          {images.map((image, i) => (
            <div key={i} className="gallery-item">
              {image.kind === "placeholder" ? (
                <div className="flex h-full w-full items-center justify-center bg-[#f4f0e8] px-6 text-center">
                  <p className="text-[1.05rem] font-semibold uppercase tracking-[0.08em] text-[#b8860b]">
                    {image.alt}
                  </p>
                </div>
              ) : (
                <Image
                  src={image.src}
                  alt={image.alt}
                  fill
                  sizes="(max-width: 768px) 300px, 400px"
                  className={`gallery-image ${image.fit === "contain" ? "!object-contain bg-[#f4f0e8]" : ""}`}
                  draggable={false}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="gallery-divider" />
    </section>
  );
}
