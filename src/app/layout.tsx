import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campeonatos | FCCMF e Armageddon",
  description: "Gestão de eventos de fisiculturismo",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
