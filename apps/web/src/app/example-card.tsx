"use client";

/** Landing page's live example: the demo seller's rating, verified deliveries and latest review. */
import Link from "next/link";
import { Stars } from "@/components/stars";
import { VerifiedTag } from "@/components/verified-tag";
import { getTrustSummary, listReviews } from "@/lib/api";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.landing;

/** Live card for one seller, linking to their trust page. Hidden if the seller can't load. */
export function ExampleCard({ slug, href }: { slug: string; href: string }) {
  const summary = useApi(() => getTrustSummary(slug), `summary-${slug}`);
  const reviews = useApi(
    () => listReviews(slug, { limit: 1 }),
    `review-${slug}`,
  );
  const data = summary.data;
  if (!data) return null;
  const latest = reviews.data?.items[0];

  return (
    <Link
      href={href}
      className="block rounded-2xl border border-card-border bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink/55">
        {T.exampleLabel}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-lg font-bold text-ink">{data.sellerName}</span>
        {data.ratingAverage !== null ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
            <Stars value={data.ratingAverage} size="sm" />
            {data.ratingAverage.toFixed(1)}
          </span>
        ) : (
          <span className="text-sm text-ink/60">{T.exampleNoReviews}</span>
        )}
        <span className="text-sm text-ink/70">
          {T.exampleDeliveries(data.verifiedDeliveryCount)}
        </span>
      </div>
      {latest ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-card-border pt-3 text-sm">
          <Stars value={latest.rating} size="sm" />
          <span className="min-w-0 truncate text-ink">“{latest.text}”</span>
          <VerifiedTag />
        </div>
      ) : null}
    </Link>
  );
}
