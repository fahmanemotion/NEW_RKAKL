import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/theme";

// Font disimpan di dalam proyek: tidak bergantung pada server luar (CSP hanya
// mengizinkan font dari situs sendiri). Outfit dipilih karena angkanya sama lebar
// (tabular), sehingga kolom rupiah tetap lurus.
const outfit = localFont({
  src: "./fonts/Outfit.woff2",
  weight: "400 800",
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SIPPT — Perencanaan & Penganggaran Terintegrasi",
  description:
    "Sistem penyusunan usulan anggaran hierarkis ala SAKTI Kemenkeu.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // izinkan zoom (aksesibilitas) — tidak mengunci maximum-scale
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" className={outfit.variable} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
