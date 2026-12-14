import type { Metadata } from "next";
import { IBM_Plex_Sans, Literata } from "next/font/google";
import "./globals.css";
import copy from "@/content/copy.cs.json";

const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: copy.site.metaTitle,
  description: copy.site.metaDescription,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="cs" className={`${plex.variable} ${literata.variable}`}>
      <body>{children}</body>
    </html>
  );
}
