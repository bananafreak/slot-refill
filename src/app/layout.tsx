import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import copy from "@/content/copy.cs.json";

const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  // Each section's page names itself first: "Klinika · Uvolněné termíny".
  title: {
    template: `%s · ${copy.site.metaTitle}`,
    default: copy.site.metaTitle,
  },
  description: copy.site.metaDescription,
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="cs" className={plex.variable}>
      <body>{children}</body>
    </html>
  );
}
