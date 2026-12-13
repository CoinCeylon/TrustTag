/**
 * Core browser-side verification logic for the trust page's "Verify independently" panel.
 * Reads Midnight directly (bypassing TrustTag's server), recounts deliveries, review count
 * and average rating, and re-checks every displayed review's text against its on-chain hash.
 *
 * Strictly part of the core product: imports only @trusttag/shared (never any anchor package).
 */
import {
  hashReview,
  sellerKeyFromSlug,
  type Hex32,
  type MidnightSellerState,
  type Review,
  type TrustSummary,
} from '@trusttag/shared';

/** On-chain seller snapshot returned by a Midnight browser reader (P2's reader or Preview indexer). */
export interface OnChainSellerVerificationData {
  state: MidnightSellerState;
  /** Optional list of reviewHashes recorded on Midnight for this seller. */
  reviewHashes?: readonly Hex32[];
  blockHeight?: number;
  network?: string;
  contractAddress?: string;
}

/** Function that reads one seller's public state directly from Midnight in the browser. */
export type ReadSellerOnChainFn = (sellerKey: Hex32) => Promise<OnChainSellerVerificationData>;

/** Result of checking one displayed review's text and on-chain presence. */
export interface ReviewVerificationItem {
  reviewId: string;
  textMatchesHash: boolean;
  foundOnChain: boolean | null;
  ok: boolean;
}

/** Numeric comparison between what the server displayed and what Midnight holds. */
export interface CountComparison<T> {
  displayed: T;
  onChain: T;
  match: boolean;
}

/** Full report rendered by <VerifyPanel />. */
export interface IndependentVerifyReport {
  overall: 'verified' | 'mismatch' | 'unavailable';
  checkedAt: string;
  sellerSlug: string;
  sellerKey: Hex32;
  network?: string;
  contractAddress?: string;
  blockHeight?: number;
  deliveries?: CountComparison<number>;
  reviews?: CountComparison<number>;
  ratingAverage?: CountComparison<number | null>;
  reviewChecks: ReviewVerificationItem[];
  errorMessage?: string;
}

/** Computes the 1-decimal rating average matching TrustSummary.ratingAverage (null when 0 reviews). */
export function computeRatingAverage(ratingSum: number, reviewCount: number): number | null {
  if (reviewCount <= 0) return null;
  return Math.round((ratingSum / reviewCount) * 10) / 10;
}

/** Inputs for verifySellerIndependently. */
export interface VerifySellerInput {
  summary: Pick<TrustSummary, 'sellerSlug' | 'ratingAverage' | 'reviewCount' | 'verifiedDeliveryCount'>;
  reviews: readonly Pick<Review, 'id' | 'sellerSlug' | 'rating' | 'text' | 'reviewHash'>[];
  readSellerOnChain: ReadSellerOnChainFn;
  now?: () => Date;
}

/**
 * Verifies a seller's displayed trust numbers and reviews directly against Midnight.
 * Buyers do not have to trust TrustTag's server when this returns overall === 'verified'.
 */
export async function verifySellerIndependently(input: VerifySellerInput): Promise<IndependentVerifyReport> {
  const checkedAt = (input.now ?? (() => new Date()))().toISOString();
  const sellerKey = sellerKeyFromSlug(input.summary.sellerSlug);

  let onChain: OnChainSellerVerificationData;
  try {
    onChain = await input.readSellerOnChain(sellerKey);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      overall: 'unavailable',
      checkedAt,
      sellerSlug: input.summary.sellerSlug,
      sellerKey,
      reviewChecks: [],
      errorMessage: message,
    };
  }

  const onChainAvg = computeRatingAverage(onChain.state.ratingSum, onChain.state.reviewCount);
  const deliveries: CountComparison<number> = {
    displayed: input.summary.verifiedDeliveryCount,
    onChain: onChain.state.deliveryCount,
    match: input.summary.verifiedDeliveryCount === onChain.state.deliveryCount,
  };
  const reviews: CountComparison<number> = {
    displayed: input.summary.reviewCount,
    onChain: onChain.state.reviewCount,
    match: input.summary.reviewCount === onChain.state.reviewCount,
  };
  const ratingAverage: CountComparison<number | null> = {
    displayed: input.summary.ratingAverage,
    onChain: onChainAvg,
    match: input.summary.ratingAverage === onChainAvg,
  };

  const onChainHashSet = onChain.reviewHashes ? new Set(onChain.reviewHashes) : null;
  const reviewChecks: ReviewVerificationItem[] = input.reviews.map((review) => {
    const expectedHash = hashReview({
      sellerSlug: review.sellerSlug,
      rating: review.rating,
      text: review.text,
    });
    const textMatchesHash = expectedHash === review.reviewHash;
    const foundOnChain = onChainHashSet ? onChainHashSet.has(review.reviewHash) : null;
    const ok = textMatchesHash && foundOnChain !== false;
    return {
      reviewId: review.id,
      textMatchesHash,
      foundOnChain,
      ok,
    };
  });

  const allReviewsOk = reviewChecks.every((item) => item.ok);
  const allMatch = deliveries.match && reviews.match && ratingAverage.match && allReviewsOk;

  return {
    overall: allMatch ? 'verified' : 'mismatch',
    checkedAt,
    sellerSlug: input.summary.sellerSlug,
    sellerKey,
    ...(onChain.network !== undefined ? { network: onChain.network } : {}),
    ...(onChain.contractAddress !== undefined ? { contractAddress: onChain.contractAddress } : {}),
    ...(onChain.blockHeight !== undefined ? { blockHeight: onChain.blockHeight } : {}),
    deliveries,
    reviews,
    ratingAverage,
    reviewChecks,
  };
}
