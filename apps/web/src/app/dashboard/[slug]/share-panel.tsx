"use client";

/** Share panel: trust link with copy, WhatsApp / Facebook share, QR code and the live badge. */
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { Card, CardTitle, INPUT_CLASS } from "@/components/ui";
import { badgeUrl } from "@/lib/api";
import { trustPageUrl } from "@/lib/format";
import { STRINGS } from "@/lib/strings";

const T = STRINGS.dashboard.share;

/** Everything a seller needs to post their trust link. */
export function SharePanel({ slug, name }: { slug: string; name: string }) {
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [badgeOk, setBadgeOk] = useState(true);

  useEffect(() => {
    const link = trustPageUrl(slug);
    setUrl(link);
    QRCode.toDataURL(link, {
      margin: 1,
      width: 240,
      color: { dark: "#1F4E79" },
    })
      .then(setQr)
      .catch(() => setQr(null));
  }, [slug]);

  const shareText = T.shareText(name, url);
  const widgetCode = url
    ? `<script src="${new URL("/widget.js", url).toString()}" data-seller="${slug}" async></script>`
    : "";

  return (
    <Card>
      <CardTitle>{T.title}</CardTitle>
      <p className="mb-3 text-sm text-slate-600">{T.lead}</p>
      <div className="flex gap-2">
        <input
          readOnly
          value={url}
          className={INPUT_CLASS}
          aria-label={T.title}
        />
        <CopyButton text={url} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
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
      <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
        {qr ? (
          <img
            src={qr}
            alt={T.qrAlt}
            width={140}
            height={140}
            className="rounded-lg border border-slate-200"
          />
        ) : null}
        <div className="space-y-3">
          {badgeOk ? (
            <div>
              <img
                src={badgeUrl(slug)}
                alt={T.badgeAlt}
                onError={() => setBadgeOk(false)}
                className="h-auto max-w-full"
              />
              <p className="mt-1 text-xs text-slate-500">{T.badgeHint}</p>
            </div>
          ) : null}
          <div>
            <p className="text-sm font-medium">{T.widget}</p>
            <p className="mb-1 text-xs text-slate-500">{T.widgetHint}</p>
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
        </div>
      </div>
    </Card>
  );
}
