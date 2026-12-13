/** Root layout: Inter font, TrustTag header and footer, mobile-first page width. */
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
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
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold text-brand"
            >
              <span
                aria-hidden
                className="grid h-7 w-7 place-items-center rounded-lg bg-brand text-sm text-white"
              >
                ✓
              </span>
              {STRINGS.app.name}
            </Link>
            <span className="text-xs text-slate-500">
              {STRINGS.app.headerNote}
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-3xl px-4 pb-10 text-center text-xs text-slate-500">
          {STRINGS.app.footer}
        </footer>
      </body>
    </html>
  );
}
