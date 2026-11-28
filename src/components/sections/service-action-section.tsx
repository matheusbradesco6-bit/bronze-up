import Image from "next/image";
import { Container } from "@/components/ui/container";
import { SectionShell } from "@/components/ui/section-shell";
import { MediaMotion } from "@/components/motion/media-motion";

export function ServiceActionSection() {
  return (
    <SectionShell tone="white">
      <Container>
        <MediaMotion>
          <div className="relative aspect-square overflow-hidden rounded-lg shadow-soft">
            <Image
              src="/images/bronze-up/space-reception-nova.jpeg"
              alt="Recepção da clínica Bronze Up"
              fill
              sizes="100vw"
              className="object-cover"
              priority
            />
          </div>
        </MediaMotion>
      </Container>
    </SectionShell>
  );
}
