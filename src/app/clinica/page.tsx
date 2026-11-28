import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ClinicGallerySection } from "@/components/sections/clinic-gallery-section";

export const metadata = {
  title: "A Clínica Bronze Up | São Domingos, SP",
  description: "Conheça o espaço moderno, climatizado e preparado da Bronze Up para uma experiência de bronzeamento com conforto e privacidade.",
};

export default function ClinicPage() {
  return (
    <>
      <Header />
      <main>
        <ClinicGallerySection />
      </main>
      <Footer />
    </>
  );
}
