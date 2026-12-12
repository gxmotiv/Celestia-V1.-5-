import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ASTRA — Western Astrology Suite",
  description: "Complete Western & advanced Western astrology: natal charts, 8 house systems, aspects, patterns, dignities, transits, progressions, returns, synastry, composite, fixed stars, Sabian symbols — computed 100% locally, free.",
  keywords: ["astrology", "western astrology", "natal chart", "birth chart", "transits", "synastry", "composite chart", "progressions", "sabian symbols", "fixed stars"],
  authors: [{ name: "ASTRA" }],
  openGraph: {
    title: "ASTRA — Western Astrology Suite",
    description: "Complete Western astrology computed 100% locally in your browser — free forever.",
    siteName: "ASTRA",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
