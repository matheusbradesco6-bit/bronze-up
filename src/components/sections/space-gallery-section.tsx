import { Container } from "@/components/ui/container";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";
import { MediaMotion } from "@/components/motion/media-motion";
import { SectionShell } from "@/components/ui/section-shell";

export function SpaceGallerySection() { return <SectionShell id="espaco" tone="white"><Container><div className="grid gap-5 md:grid-cols-2"><MediaMotion parallax><ImagePlaceholder label="Sala Bronze Up" fileName="space-treatment-room-final.webp" aspectRatio="4:5" description="Fotografia vertical do equipamento e da sala de atendimento." className="aspect-[4/5]" /></MediaMotion><MediaMotion parallax delay={0.08}><ImagePlaceholder label="Recepção Bronze Up" fileName="space-reception-final.webp" aspectRatio="4:5" description="Fotografia vertical da recepção e área de acolhimento." className="aspect-[4/5]" /></MediaMotion></div></Container></SectionShell>; }
