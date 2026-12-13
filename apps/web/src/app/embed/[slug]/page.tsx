/**
 * "/embed/[slug]": the website widget. A seller's site shows it in an iframe (inserted by
 * public/widget.js): rating, counts, the last 3 reviews and a link to the full trust page,
 * where anyone can check the reviews against the blockchain. No TrustTag header or footer.
 */
import type { Metadata } from "next";
import {
  TrustTagError,
  type Review,
  type TrustSummary,
} from "@trusttag/shared";
import { Stars } from "@/components/stars";
import { VerifiedTag } from "@/components/verified-tag";
import { getTrustSummary, listReviews } from "@/lib/api";
import { formatDate, trustPageUrl } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import { AutoHeight } from "./auto-height";

const T = STRINGS.trust;
const E = STRINGS.embed;
/** How many reviews the widget shows. */
const WIDGET_REVIEWS = 3;

type Props = { params: Promise<{ slug: string }> };

type Loaded =
  | { ok: true; summary: TrustSummary; reviews: Review[] }
  | { ok: false; message: string };

async function load(slug: string): Promise<Loaded> {
  try {
    const [summary, page] = await Promise.all([
      getTrustSummary(slug),
      listReviews(slug, { limit: WIDGET_REVIEWS }),
    ]);
    return { ok: true, summary, reviews: page.items };
  } catch (err) {
    const notFound =
      err instanceof TrustTagError && err.code === "SELLER_NOT_FOUND";
    return { ok: false, message: notFound ? E.notFound : E.unavailable };
  }
}

/** The widget is a copy of the trust page, so search engines should skip it. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  return { title: E.title(slug), robots: { index: false, follow: false } };
}

/** The widget. */
export default async function EmbedPage({ params }: Props) {
  const { slug } = await params;
  const data = await load(slug);
  const trustUrl = trustPageUrl(slug);

  return (
    <div className="p-1">
      <AutoHeight slug={slug} />
      <div className="rounded-2xl border border-card-border border-t-4 border-t-primary bg-white p-4 text-sm shadow-sm">
        {data.ok ? (
          <Widget summary={data.summary} reviews={data.reviews} />
        ) : (
          <p className="text-ink/70">{data.message}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-card-border pt-3">
          {data.ok ? (
            <a
              href={trustUrl}
              target="_blank"
              rel="noopener"
              className="font-semibold text-primary underline-offset-2 hover:underline"
            >
              {E.seeAll}
            </a>
          ) : null}
          <a
            href={trustUrl}
            target="_blank"
            rel="noopener"
            className="flex items-center gap-1 text-xs text-slate-500"
          >
            <span
              aria-hidden
              className="grid h-4 w-4 place-items-center rounded bg-primary text-[10px] text-white"
            >
              ✓
            </span>
            {E.poweredBy}
          </a>
        </div>
      </div>
    </div>
  );
}

function Widget({
  summary,
  reviews,
}: {
  summary: TrustSummary;
  reviews: Review[];
}) {
  return (
    <>
      <p className="text-xs font-semibold uppercase tracking-wide text-success">
        ✓ {T.verifiedBy}
      </p>
      <p className="mt-0.5 text-lg font-bold text-ink">
        {summary.sellerName}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {summary.ratingAverage === null ? (
          <span className="text-slate-600">{T.newSeller}</span>
        ) : (
          <>
            <span className="text-2xl font-bold leading-none">
              {summary.ratingAverage.toFixed(1)}
            </span>
            <Stars value={summary.ratingAverage} size="md" />
          </>
        )}
      </div>
      <p className="mt-1 text-slate-700">
        {T.reviews(summary.reviewCount)} ·{" "}
        {T.deliveries(summary.verifiedDeliveryCount)}
        {summary.sources.midnight === "mock" ? (
          <span className="text-slate-400"> {STRINGS.common.demo}</span>
        ) : null}
      </p>

      {reviews.length > 0 ? (
        <>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            {E.latest}
          </p>
          <ul className="divide-y divide-slate-100">
            {reviews.map((review) => (
              <li key={review.id} className="space-y-1 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Stars value={review.rating} size="sm" />
                  <VerifiedTag />
                  <span className="text-xs text-slate-500">
                    {formatDate(review.createdAt)}
                  </span>
                </div>
                <p className="line-clamp-3 whitespace-pre-line">
                  {review.text}
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
