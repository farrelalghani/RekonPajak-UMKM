import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "RekonPajak UMKM — Rekonsiliasi Marketplace, Simulator PPh 0,5% & Mini-ERP SAK EMKM",
  description:
    "Alat gratis privacy-first untuk seller Shopee, TikTok Shop, dan Tokopedia: rekonsiliasi omzet lokal, simulator PPh Final 0,5%, dan double-entry ledger SAK EMKM.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="flex min-h-screen flex-col antialiased">
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
