/** Root layout: Inter font and the TrustTag header and footer (left out on the widget). */
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import { SiteChrome } from "@/components/site-chrome";
import { STRINGS } from "@/lib/strings";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: STRINGS.app.name, template: `%s · ${STRINGS.app.name}` },
  description: STRINGS.app.tagline,
  metadataBase: new URL(process.env.WEB_BASE_URL || "http://localhost:3000"),
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1F4E79",
};

/** Wraps every page. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="min-h-screen font-sans antialiased">
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
