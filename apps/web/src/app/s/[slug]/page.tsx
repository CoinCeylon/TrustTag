/**
 * "/s/[slug]": the public trust page. Rating, counts and the spread from Midnight, fraud
 * warnings, anonymous "Verified Purchase" reviews with seller replies, P3's "Verify
 * independently" panel and the optional anchor banner. There is no delete button anywhere.
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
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
        <h1 className="mt-1 text-3xl font-bold text-brand">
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
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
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
          <p className="font-semibold">{T.flagsTitle}</p>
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
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {T.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
