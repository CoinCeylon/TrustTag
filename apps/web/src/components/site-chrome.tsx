"use client";

/**
 * TrustTag header and footer around every page, except the widget (/embed/…), which lives
 * inside other people's websites and must show only itself.
 */
import { PlayCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { STRINGS } from "@/lib/strings";

/** Paths that render bare, without the TrustTag header and footer. */
const BARE_PREFIXES = ["/embed/"];

/** Buyer review pages stay distraction-free without demo/seller nav links. */
const BUYER_PREFIXES = ["/r/"];

/** Wraps a page in the header, a centred main column and the footer. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (BARE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return <>{children}</>;
  }
  const isDashboard = pathname.startsWith("/dashboard/");
  const isBuyerPage = BUYER_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );
  const widthClass = isDashboard ? "max-w-5xl" : "max-w-3xl";

  return (
    <>
      <header className="border-b border-white/10 bg-ink">
        <div
          className={`mx-auto flex ${widthClass} items-center justify-between gap-4 px-4 py-3`}
        >
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-white"
          >
            <span
              aria-hidden
              className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-white"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                className="h-4 w-4"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4.5 10.5l3.5 3.5 7.5-8" />
              </svg>
            </span>
            {STRINGS.app.name}
          </Link>
          {isBuyerPage ? (
            <span className="text-xs text-white/70">
              {STRINGS.app.headerNote}
            </span>
          ) : (
            <nav
              aria-label="Primary"
              className="flex items-center gap-1 text-xs font-medium sm:gap-2 sm:text-sm"
            >
              <Link
                href="/"
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  pathname === "/"
                    ? "bg-white/10 font-semibold text-accent"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {STRINGS.app.nav.home}
              </Link>
              <Link
                href="/rider"
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  pathname.startsWith("/rider")
                    ? "bg-white/10 font-semibold text-accent"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {STRINGS.app.nav.rider}
              </Link>
              <Link
                href="/dev/sms"
                className={`rounded-lg px-2.5 py-1.5 transition-colors ${
                  pathname.startsWith("/dev/sms")
                    ? "bg-white/10 font-semibold text-accent"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`}
              >
                {STRINGS.app.nav.sms}
              </Link>
              <Link
                href="/demo"
                className={`rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                  pathname.startsWith("/demo")
                    ? "bg-white/10 text-accent"
                    : "bg-accent text-ink hover:bg-accent-dark"
                }`}
              >
                {STRINGS.app.nav.demo}
              </Link>
            </nav>
          )}
        </div>
      </header>
      <main className={`mx-auto ${widthClass} px-4 py-6`}>{children}</main>
      <footer
        className={`mx-auto ${widthClass} flex flex-col items-center gap-3 px-4 pb-10 text-center text-xs text-ink/70`}
      >
        {!isBuyerPage && !pathname.startsWith("/demo") && (
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-ink/70">{STRINGS.app.footerDemoHint}</p>
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-ink shadow-md transition-colors hover:bg-accent-dark"
            >
              <PlayCircle size={18} strokeWidth={2} aria-hidden />
              {STRINGS.app.footerDemoGuide}
            </Link>
          </div>
        )}
        <span>{STRINGS.app.footer}</span>
      </footer>
    </>
  );
}
