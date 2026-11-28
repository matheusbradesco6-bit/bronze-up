import { Container } from "@/components/ui/container";
import { ImagePlaceholder } from "@/components/ui/image-placeholder";
import { MediaMotion } from "@/components/motion/media-motion";
import { SectionHeading } from "@/components/ui/section-heading";
import { SectionShell } from "@/components/ui/section-shell";

export function ExperienceSection() { return <SectionShell id="tecnologia"><Container className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20"><MediaMotion parallax><ImagePlaceholder label="Atendimento Bronze Up" fileName="experience-service.webp" aspectRatio="4:5" description="Profissional atendendo uma cliente em ambiente claro, organizado e sofisticado." className="aspect-[4/5]" /></MediaMotion><SectionHeading eyebrow="A experiência Bronze Up" title="Mais do que uma sessão, um momento para você." description="Cada detalhe da experiência é pensado para oferecer acolhimento, personalização e uma sensação de cuidado do início ao fim." /></Container></SectionShell>; }
