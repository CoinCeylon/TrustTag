'use client';

/**
 * Trust page "Verify independently" panel (owned by P3, core product).
 * Lets any visitor's browser read Midnight directly, recount deliveries and ratings,
 * and re-check every review's text without trusting TrustTag's server.
 */
import { useState } from 'react';
import type { Review, TrustSummary } from '@trusttag/shared';
import {
  verifySellerIndependently,
  type IndependentVerifyReport,
  type ReadSellerOnChainFn,
} from './verify-independently.js';

/** Props accepted by <VerifyPanel /> on the trust page (/s/[slug]). */
export interface VerifyPanelProps {
  summary: Pick<TrustSummary, 'sellerSlug' | 'ratingAverage' | 'reviewCount' | 'verifiedDeliveryCount'>;
  reviews: readonly Pick<Review, 'id' | 'sellerSlug' | 'rating' | 'text' | 'reviewHash'>[];
  /** Browser-side Midnight reader (from @trusttag/midnight-client/browser once P2 lands it). */
  readSellerOnChain: ReadSellerOnChainFn;
}

function formatRating(value: number | null): string {
  return value === null ? 'No reviews yet' : `${value.toFixed(1)} / 5`;
}

/** Interactive panel that re-verifies a seller's rating, delivery count and reviews directly from the blockchain. */
export function VerifyPanel({ summary, reviews, readSellerOnChain }: VerifyPanelProps) {
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<IndependentVerifyReport | null>(null);

  async function handleVerify(): Promise<void> {
    setChecking(true);
    try {
      const next = await verifySellerIndependently({ summary, reviews, readSellerOnChain });
      setReport(next);
    } finally {
      setChecking(false);
    }
  }

  const passedReviews = report ? report.reviewChecks.filter((item) => item.ok).length : 0;
  const totalReviews = report ? report.reviewChecks.length : 0;

  return (
    <section
      aria-label="Verify independently"
      className="rounded-2xl border border-card-border border-t-4 border-t-primary bg-white p-4 text-ink shadow-sm"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-ink">Verify independently</h2>
          <p className="mt-0.5 text-sm text-ink/70">
            Check these numbers and reviews directly against the blockchain — no need to trust our server.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void handleVerify();
          }}
          disabled={checking}
          className="inline-flex items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {checking ? 'Checking blockchain…' : report ? 'Check again' : 'Verify independently'}
        </button>
      </div>

      {report ? (
        <div aria-live="polite" className="mt-4 rounded-xl bg-surface p-3.5">
          {report.overall === 'verified' ? (
            <div className="flex items-center gap-2 font-medium text-success">
              <span aria-hidden="true">✓</span>
              <span>Verified on the blockchain — counts and review texts match.</span>
            </div>
          ) : report.overall === 'mismatch' ? (
            <div className="flex items-center gap-2 font-medium text-red-700">
              <span aria-hidden="true">!</span>
              <span>Mismatch detected between this page and the blockchain record.</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 font-medium text-red-700">
              <span aria-hidden="true">!</span>
              <span>Could not reach the blockchain right now. Please try again.</span>
            </div>
          )}

          {report.errorMessage ? <p className="mt-1 text-xs text-slate-500">{report.errorMessage}</p> : null}

          {report.deliveries && report.reviews && report.ratingAverage ? (
            <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-card-border bg-white px-3 py-2">
                <dt className="text-slate-600">Verified deliveries</dt>
                <dd className={report.deliveries.match ? 'font-medium text-success' : 'font-medium text-red-700'}>
                  {report.deliveries.match
                    ? `${report.deliveries.onChain} ✓`
                    : `Page: ${report.deliveries.displayed} · Chain: ${report.deliveries.onChain}`}
                </dd>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-card-border bg-white px-3 py-2">
                <dt className="text-slate-600">Verified reviews</dt>
                <dd className={report.reviews.match ? 'font-medium text-success' : 'font-medium text-red-700'}>
                  {report.reviews.match
                    ? `${report.reviews.onChain} ✓`
                    : `Page: ${report.reviews.displayed} · Chain: ${report.reviews.onChain}`}
                </dd>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-card-border bg-white px-3 py-2">
                <dt className="text-slate-600">Average rating</dt>
                <dd
                  className={report.ratingAverage.match ? 'font-medium text-success' : 'font-medium text-red-700'}
                >
                  {report.ratingAverage.match
                    ? `${formatRating(report.ratingAverage.onChain)} ✓`
                    : `Page: ${formatRating(report.ratingAverage.displayed)} · Chain: ${formatRating(report.ratingAverage.onChain)}`}
                </dd>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-card-border bg-white px-3 py-2">
                <dt className="text-slate-600">Review text checks</dt>
                <dd
                  className={
                    passedReviews === totalReviews ? 'font-medium text-success' : 'font-medium text-red-700'
                  }
                >
                  {totalReviews === 0
                    ? 'No reviews to check ✓'
                    : passedReviews === totalReviews
                      ? `${passedReviews}/${totalReviews} untouched ✓`
                      : `${passedReviews}/${totalReviews} matched`}
                </dd>
              </div>
            </dl>
          ) : null}

          {report.blockHeight !== undefined ? (
            <p className="mt-3 text-xs text-slate-500">
              Checked directly against Midnight{report.network ? ` (${report.network})` : ''} block #
              {report.blockHeight}.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
