/**
 * In-memory copy of the VerifiedBuyers ledger, with the same checks in the same order as
 * contracts/midnight/src/verified-buyers.compact. Lives in the server process only.
 */
import { TrustTagError, type ChainRef, type Hex32 } from "@trusttag/shared";
import type {
  MidnightLedgerSnapshot,
  MidnightReviewRecord,
  MidnightSellerState,
} from "../types.js";

/** Contract error messages, word for word, so mock and real errors read the same. */
export const CONTRACT_ERRORS = {
  sellerNotRegistered: "Seller is not registered",
  badRating: "Rating must be between 1 and 5",
  invalidPass: "Invalid review pass",
  alreadyUsed: "Review pass already used",
} as const;

/** What a mock review submission returns before it is mapped to a SubmitReviewResult. */
export type MockReviewOutcome =
  | { ok: true; ref: ChainRef }
  | { ok: false; reason: keyof typeof CONTRACT_ERRORS };

/** One shared mock ledger: sellers, commitments, nullifiers and the append-only review log. */
export class MockLedger {
  private readonly sellers = new Map<Hex32, MidnightSellerState>();
  private readonly commitments = new Set<Hex32>();
  private readonly nullifiers = new Set<Hex32>();
  private readonly reviewLog: MidnightReviewRecord[] = [];
  private txCount = 0;

  /** Registers a seller with zero counters. Registering twice changes nothing. */
  registerSeller(sellerKey: Hex32): ChainRef {
    if (!this.sellers.has(sellerKey)) {
      this.sellers.set(sellerKey, {
        registered: true,
        deliveryCount: 0,
        reviewCount: 0,
        ratingSum: 0,
      });
    }
    return this.nextTx();
  }

  /** Adds a delivery commitment and bumps the seller's delivery count. */
  addCommitment(sellerKey: Hex32, commitment: Hex32): ChainRef {
    const seller = this.sellers.get(sellerKey);
    if (!seller) {
      throw new TrustTagError(
        "SELLER_NOT_FOUND",
        CONTRACT_ERRORS.sellerNotRegistered,
      );
    }
    this.commitments.add(commitment);
    seller.deliveryCount += 1;
    return this.nextTx();
  }

  /** Records a review if the commitment exists and the nullifier is unused (contract order). */
  submitReview(input: {
    sellerKey: Hex32;
    commitment: Hex32;
    nullifier: Hex32;
    rating: number;
    reviewHash: Hex32;
  }): MockReviewOutcome {
    const seller = this.sellers.get(input.sellerKey);
    if (!seller) return { ok: false, reason: "sellerNotRegistered" };
    if (
      !Number.isInteger(input.rating) ||
      input.rating < 1 ||
      input.rating > 5
    ) {
      return { ok: false, reason: "badRating" };
    }
    if (!this.commitments.has(input.commitment)) {
      return { ok: false, reason: "invalidPass" };
    }
    if (this.nullifiers.has(input.nullifier)) {
      return { ok: false, reason: "alreadyUsed" };
    }
    this.nullifiers.add(input.nullifier);
    seller.reviewCount += 1;
    seller.ratingSum += input.rating;
    this.reviewLog.push({
      index: this.reviewLog.length,
      sellerKey: input.sellerKey,
      nullifier: input.nullifier,
      reviewHash: input.reviewHash,
      rating: input.rating,
    });
    return { ok: true, ref: this.nextTx() };
  }

  /** Public counters for a seller (all zero and registered=false if unknown). */
  getSellerState(sellerKey: Hex32): MidnightSellerState {
    const seller = this.sellers.get(sellerKey);
    return seller
      ? { ...seller }
      : { registered: false, deliveryCount: 0, reviewCount: 0, ratingSum: 0 };
  }

  /** Copies of the review log from `fromIndex` on, in ledger order. */
  listReviews(fromIndex = 0): MidnightReviewRecord[] {
    if (!Number.isInteger(fromIndex) || fromIndex < 0) {
      throw new TrustTagError(
        "VALIDATION_FAILED",
        "fromIndex must be a whole number, 0 or more.",
      );
    }
    return this.reviewLog.slice(fromIndex).map((record) => ({ ...record }));
  }

  /** The review recorded under this nullifier, if any. */
  findReview(nullifier: Hex32): MidnightReviewRecord | undefined {
    const record = this.reviewLog.find((r) => r.nullifier === nullifier);
    return record ? { ...record } : undefined;
  }

  /** The whole ledger, in the GET /api/dev/midnight-ledger shape (copies). */
  snapshot(): MidnightLedgerSnapshot {
    return {
      reviews: this.listReviews(),
      sellers: [...this.sellers.entries()].map(([sellerKey, state]) => ({
        sellerKey,
        state: { ...state },
      })),
    };
  }

  private nextTx(): ChainRef {
    this.txCount += 1;
    return {
      chain: "midnight",
      txId: `mock-mn-${this.txCount}`,
      explorerUrl: null,
      mock: true,
    };
  }
}
