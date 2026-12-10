import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Torneo LoL — Formato Suizo & Playoffs",
  description:
    "Plataforma de gestión y visualización de torneos 5v5 de League of Legends en Formato Suizo con Playoffs Top 8.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-[#070b14] text-slate-100 antialiased selection:bg-amber-500/30 selection:text-amber-200">
        {children}
      </body>
    </html>
  );
}
