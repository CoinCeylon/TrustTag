"use client";

/**
 * TrustTag header and footer around every page, except the widget (/embed/…), which lives
 * inside other people's websites and must show only itself.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { STRINGS } from "@/lib/strings";

/** Paths that render bare, without the TrustTag header and footer. */
const BARE_PREFIXES = ["/embed/"];

/** Wraps a page in the header, a centred main column and the footer. */
export function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (BARE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return <>{children}</>;
  }
  return (
    <>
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
    </>
  );
}
