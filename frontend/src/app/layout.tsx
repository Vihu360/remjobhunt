import type { Metadata, Viewport } from "next";
import { Figtree, Gabarito } from "next/font/google";
import { Suspense } from "react";
import { PremiumProvider } from "@/components/premium";
import { Progress } from "@/components/progress";
import { OPEN_GRAPH, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const display = Gabarito({ variable: "--font-display", subsets: ["latin"] });
const body = Figtree({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  // Relative addresses in metadata (canonical, Open Graph) are read against this.
  metadataBase: new URL(SITE_URL),
  title: `${SITE_NAME}: startup and remote jobs straight from the companies hiring`,
  description: SITE_DESCRIPTION,
  // No title here: link previews fall back to each page's own <title>.
  openGraph: OPEN_GRAPH,
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#fafbf7", colorScheme: "light" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`} data-scroll-behavior="smooth">
      <body><Suspense fallback={null}><Progress /></Suspense><PremiumProvider>{children}</PremiumProvider></body>
    </html>
  );
}
