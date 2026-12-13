"use client";

/** Share panel: trust link with copy, WhatsApp / Facebook share, downloadable QR code, live badge, and widget. */
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Card, CardTitle, INPUT_CLASS } from "@/components/ui";
import { badgeUrl } from "@/lib/api";
import { trustPageUrl } from "@/lib/format";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.dashboard.share;

/** Everything a seller needs to share their trust page and embed their badge/widget. */
export function SharePanel({ slug, name }: { slug: string; name: string }) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [badgeOk, setBadgeOk] = useState(true);

  useEffect(() => {
    const link = trustPageUrl(slug);
    setUrl(link);
    const primary = getComputedStyle(document.documentElement)
      .getPropertyValue("--color-primary")
      .trim();
    QRCode.toDataURL(link, {
      margin: 1,
      width: 240,
      ...(primary ? { color: { dark: primary } } : {}),
    })
      .then(setQr)
      .catch(() => setQr(null));
  }, [slug]);

  const shareText = T.shareText(name, url);
  const widgetCode = url
    ? `<script src="${new URL("/widget.js", url).toString()}" data-seller="${slug}" async></script>`
    : "";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="space-y-4">
        <div>
          <CardTitle>{T.title}</CardTitle>
          <p className="text-sm text-ink/70">{T.lead}</p>
        </div>

        <div className="flex gap-2">
          <input
            readOnly
            value={url}
            className={`${INPUT_CLASS} text-sm`}
            aria-label={T.title}
          />
          <CopyButton text={url} />
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white"
          >
            {T.whatsapp}
          </a>
          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-[#1877F2] px-4 py-2.5 text-sm font-semibold text-white"
          >
            {T.facebook}
          </a>
        </div>

        {qr ? (
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-card-border bg-surface p-3">
            <img
              src={qr}
              alt={T.qrAlt}
              width={112}
              height={112}
              className="rounded-lg border border-card-border bg-white"
            />
            <div className="space-y-1.5">
              <p className="text-sm font-bold text-ink">{T.qrTitle}</p>
              <p className="text-xs text-ink/70">{T.qrHint}</p>
              <a
                href={qr}
                download={`${slug}-trusttag-qr.png`}
                className="inline-flex items-center rounded-xl border border-primary bg-white px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary-tint"
              >
                {T.qrDownload}
              </a>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4">
        {badgeOk ? (
          <div>
            <CardTitle>{T.badgeTitle}</CardTitle>
            <div className="rounded-xl border border-card-border bg-surface p-3">
              <img
                src={badgeUrl(slug)}
                alt={T.badgeAlt}
                onError={() => setBadgeOk(false)}
                className="h-auto max-w-full"
              />
            </div>
            <p className="mt-2 text-xs text-ink/65">{T.badgeHint}</p>
          </div>
        ) : null}

        <div>
          <p className="text-sm font-bold text-ink">{T.widget}</p>
          <p className="mb-2 text-xs text-ink/70">{T.widgetHint}</p>
          <div className="flex gap-2">
            <input
              readOnly
              value={widgetCode}
              className={`${INPUT_CLASS} font-mono text-xs`}
              aria-label={T.widget}
            />
            <CopyButton text={widgetCode} />
          </div>
        </div>
      </Card>
    </div>
  );
}
