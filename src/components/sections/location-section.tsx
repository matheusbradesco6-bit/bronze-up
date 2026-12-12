import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { SectionShell } from "@/components/ui/section-shell";
import { siteConfig } from "@/data/site-content";
import { Navigation } from "lucide-react";

export function LocationSection() {
  return (
    <SectionShell id="contato" tone="sand">
      <Container className="grid items-center gap-12 lg:grid-cols-[.8fr_1.2fr] lg:gap-20">
        <div>
          <SectionHeading eyebrow="Localização" title="BRONZE UP." />
          <p className="mt-6 text-base text-brown/70 leading-relaxed">
            {siteConfig.locationDescription}
          </p>
          <div className="mt-8 space-y-4">
            <p className="text-base text-brown font-medium flex items-start gap-3">
              <span className="text-xl mt-0.5">📍</span>
              <span>
                <strong>Rua Brigadeiro Henrique Fontenelle, 237</strong><br />
                Sala 2 • Parque São Domingos • São Paulo – SP<br />
                CEP 05125-000
              </span>
            </p>
          </div>
          <div className="mt-7 flex items-center gap-3">
            <a
              href={siteConfig.locationPath}
              aria-label="Traçar rota no Google Maps"
              className="inline-flex size-11 items-center justify-center rounded-full border border-brown/25 text-brown transition-colors hover:border-brown hover:bg-brown hover:text-white"
            >
              <Navigation className="size-5" aria-hidden />
            </a>
            <Button href={siteConfig.locationPath} variant="secondary">
              Ver no Google Maps
            </Button>
          </div>
        </div>
        <div className="relative aspect-[16/10] overflow-hidden border border-brown/10 bg-ivory shadow-soft">
          <iframe
            src={siteConfig.mapsEmbedUrl}
            title="Mapa da localização da Bronze Up"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 h-full w-full border-0"
            allowFullScreen
          />
        </div>
      </Container>
    </SectionShell>
  );
}
