import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  // TODO: adicionar metadataBase quando o domínio oficial estiver confirmado.
  title: { default: "Bronze Up | Bronzeamento em São Domingos, SP", template: "%s | Bronze Up" },
  description: "Experiência de bronzeamento artificial em São Domingos, São Paulo, com atendimento personalizado, cuidado e naturalidade.",
  openGraph: { title: "Bronze Up | Bronzeamento em São Domingos, SP", description: "Experiência de bronzeamento artificial com cuidado, naturalidade e atendimento personalizado.", locale: "pt_BR", type: "website", siteName: "Bronze Up" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#F8F5F0" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
      </body>
    </html>
  );
}
