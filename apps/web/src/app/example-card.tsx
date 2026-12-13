"use client";

/**
 * Landing page's live example: the demo seller's rating, verified deliveries and latest review.
 * While that seller has no reviews yet, it shows the hero's sample content, labelled "Sample".
 */
import Link from "next/link";
import { Stars } from "@/components/stars";
import { VerifiedTag } from "@/components/verified-tag";
import { getTrustSummary, listReviews } from "@/lib/api";
import { STRINGS } from "@/lib/strings";
import { useApi } from "@/lib/use-api";

const T = STRINGS.landing;

/** What the card shows, live or sample. */
interface CardContent {
  label: string;
  sellerName: string;
  rating: number;
  deliveries: number;
  review: { rating: number; text: string };
}

/** The sample shown until the seller has a review. */
const SAMPLE: CardContent = {
  label: T.sample.label,
  sellerName: T.sample.sellerName,
  rating: T.sample.rating,
  deliveries: T.sample.deliveries,
  review: T.sample.reviews[0],
};

/** Live card for one seller, linking to their trust page. */
export function ExampleCard({ slug, href }: { slug: string; href: string }) {
  const summary = useApi(() => getTrustSummary(slug), `summary-${slug}`);
  const reviews = useApi(
    () => listReviews(slug, { limit: 1 }),
    `review-${slug}`,
  );
  if (summary.loading && !summary.data) return null;
  const data = summary.data;
  const latest = reviews.data?.items[0];
  const content: CardContent =
    data && data.ratingAverage !== null && latest
      ? {
          label: T.exampleLabel,
          sellerName: data.sellerName,
          rating: data.ratingAverage,
          deliveries: data.verifiedDeliveryCount,
          review: { rating: latest.rating, text: latest.text },
        }
      : SAMPLE;

  return (
    <Link
      href={href}
      className="block rounded-2xl border border-card-border bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-ink/55">
        {content.label}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-lg font-bold text-ink">{content.sellerName}</span>
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
          <Stars value={content.rating} size="sm" />
          {content.rating.toFixed(1)}
        </span>
        <span className="text-sm text-ink/70">
          {T.exampleDeliveries(content.deliveries)}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-card-border pt-3 text-sm">
        <Stars value={content.review.rating} size="sm" />
        <span className="min-w-0 truncate text-ink">
          “{content.review.text}”
        </span>
        <VerifiedTag />
      </div>
    </Link>
  );
}
