/**
 * "/s/[slug]": the public trust page. Rating, counts and the spread from Midnight, fraud
 * warnings, anonymous "Verified Purchase" reviews with seller replies, P3's "Verify
 * independently" panel and the optional anchor banner. There is no delete button anywhere.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { TrustTagError, type TrustSummary } from "@trusttag/shared";
import { AnchorBannerSlot } from "@/components/anchor-slots";
import { Stars } from "@/components/stars";
import { Card, CardTitle, Notice } from "@/components/ui";
import { getTrustSummary, listReviews } from "@/lib/api";
import { formatMonth } from "@/lib/format";
import { STRINGS } from "@/lib/strings";
import { ReviewList } from "./review-list";
import { VerifySlot } from "./verify-slot";

const T = STRINGS.trust;

type Props = { params: Promise<{ slug: string }> };

async function loadSummary(slug: string): Promise<TrustSummary> {
  try {
    return await getTrustSummary(slug);
  } catch (err) {
    if (err instanceof TrustTagError && err.code === "SELLER_NOT_FOUND")
      notFound();
    throw err;
  }
}

/** Title and link-preview text from live numbers. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const summary = await getTrustSummary(slug);
    const rating =
      summary.ratingAverage === null
        ? T.newSeller
        : `${summary.ratingAverage.toFixed(1)}★`;
    const title = T.metaTitle(summary.sellerName);
    const description = T.metaDescription(
      summary.sellerName,
      rating,
      summary.verifiedDeliveryCount,
    );
    return {
      title,
      description,
      openGraph: {
        title,
        description,
        type: "website",
        siteName: STRINGS.app.name,
      },
      twitter: { card: "summary_large_image", title, description },
    };
  } catch {
    return { title: T.notFoundTitle };
  }
}

/** The trust page. */
export default async function TrustPage({ params }: Props) {
  const { slug } = await params;
  const [summary, firstPage] = await Promise.all([
    loadSummary(slug),
    listReviews(slug, { limit: 20 }),
  ]);

  return (
    <div className="space-y-5">
      <Card>
        <p className="text-xs font-semibold uppercase tracking-wide text-success">
          ✓ {T.verifiedBy}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">
          {summary.sellerName}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {summary.ratingAverage === null ? (
            <span className="text-lg text-slate-600">{T.newSeller}</span>
          ) : (
            <>
              <span className="text-5xl font-bold leading-none">
                {summary.ratingAverage.toFixed(1)}
              </span>
              <Stars value={summary.ratingAverage} size="lg" />
            </>
          )}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink/70">
          <li>
            <b>{T.reviews(summary.reviewCount)}</b>
          </li>
          <li>
            <b>{T.deliveries(summary.verifiedDeliveryCount)}</b>
          </li>
          <li>{T.activeSince(formatMonth(summary.activeSince))}</li>
        </ul>
        {summary.sources.midnight === "mock" ? (
          <p className="mt-2 text-xs text-slate-500">{T.demoData}</p>
        ) : null}
      </Card>

      {summary.flags.length > 0 ? (
        <Notice tone="warning">
          <p className="inline-flex items-center gap-1.5 font-semibold">
            <TriangleAlert size={20} strokeWidth={1.75} aria-hidden />
            {T.flagsTitle}
          </p>
          <ul className="mt-1 list-disc pl-5">
            {summary.flags.map((flag) => (
              <li key={flag.code}>{flag.message}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <AnchorBannerSlot />

      <Card>
        <CardTitle>{T.reviewsTitle}</CardTitle>
        <ReviewList
          slug={slug}
          sellerName={summary.sellerName}
          initial={firstPage.items}
          initialCursor={firstPage.nextCursor}
        />
      </Card>

      <VerifySlot summary={summary} reviews={firstPage.items} />

      <Card>
        <CardTitle>{T.howTitle}</CardTitle>
        <ul className="grid gap-4 sm:grid-cols-3">
          {T.how.map((point) => (
            <li key={point.label} className="flex items-start gap-3">
              <span
                aria-hidden
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-tint text-primary"
              >
                <HowIcon name={point.icon} />
              </span>
              <span className="text-sm">
                <span className="block font-semibold text-ink">
                  {point.label}
                </span>
                <span className="text-ink/70">{point.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** SVG paths for the "Why you can trust these reviews" icons. */
const HOW_ICON_PATHS = {
  check: ["M4.5 10.5l3.5 3.5 7.5-8"],
  anonymous: [
    "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    "M4 17c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5",
    "M3 3l14 14",
  ],
  lock: [
    "M5 9h10v8H5z",
    "M7 9V6.5a3 3 0 0 1 6 0V9",
  ],
} as const;

/** Small line icon for one "why you can trust" point. */
function HowIcon({ name }: { name: keyof typeof HOW_ICON_PATHS }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="h-4 w-4"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {HOW_ICON_PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
