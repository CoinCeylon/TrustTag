/**
 * Answers reader questions from a mock ledger snapshot (GET /api/dev/midnight-ledger).
 * Browser-safe and pure, so the HTTP mock reader and the browser functions agree exactly.
 */
import { TrustTagError, type Hex32 } from "@trusttag/shared";
import type {
  MidnightLedgerSnapshot,
  MidnightReviewRecord,
  MidnightSellerState,
} from "../types.js";

const UNREGISTERED: MidnightSellerState = {
  registered: false,
  deliveryCount: 0,
  reviewCount: 0,
  ratingSum: 0,
};

/** A seller's counters in the snapshot (all zero and registered=false if unknown). */
export function sellerStateIn(
  snapshot: MidnightLedgerSnapshot,
  sellerKey: Hex32,
): MidnightSellerState {
  const entry = snapshot.sellers.find((s) => s.sellerKey === sellerKey);
  return entry ? { ...entry.state } : { ...UNREGISTERED };
}

/** All review records from `fromIndex` on, in ledger order. */
export function reviewsFrom(
  snapshot: MidnightLedgerSnapshot,
  fromIndex = 0,
): MidnightReviewRecord[] {
  if (!Number.isInteger(fromIndex) || fromIndex < 0) {
    throw new TrustTagError(
      "VALIDATION_FAILED",
      "fromIndex must be a whole number, 0 or more.",
    );
  }
  return [...snapshot.reviews]
    .sort((a, b) => a.index - b.index)
    .filter((r) => r.index >= fromIndex);
}

/** One seller's review records, in ledger order. */
export function sellerReviewsIn(
  snapshot: MidnightLedgerSnapshot,
  sellerKey: Hex32,
): MidnightReviewRecord[] {
  return reviewsFrom(snapshot).filter((r) => r.sellerKey === sellerKey);
}

/** True if the snapshot has a review with this nullifier, seller and reviewHash. */
export function isRecordedIn(
  snapshot: MidnightLedgerSnapshot,
  sellerKey: Hex32,
  nullifier: Hex32,
  reviewHash: Hex32,
): boolean {
  return snapshot.reviews.some(
    (r) =>
      r.nullifier === nullifier &&
      r.sellerKey === sellerKey &&
      r.reviewHash === reviewHash,
  );
}
