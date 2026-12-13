/**
 * Read-only view of the VerifiedBuyers Midnight contract used by the anchor and verifier.
 * Swap the implementation for @trusttag/midnight-client's review-log reader once P2 lands it.
 */
import type { ReviewLogEntry } from '@trusttag/anchor-core';
import type { Hex32, MidnightSellerState } from '@trusttag/shared';

/** Decoded public state of the VerifiedBuyers contract at a single Midnight block height. */
export interface MidnightSnapshot {
  network: string;
  contractAddress: string;
  blockHeight: number;
  blockHash: Hex32;
  entries: ReviewLogEntry[];
  sellers: Record<Hex32, MidnightSellerState>;
}

/** Options for reading the contract at a specific historical block height. */
export interface ReadSnapshotOptions {
  blockHeight?: number;
}

/** Read-only interface to the public VerifiedBuyers ledger on Midnight. */
export interface MidnightReviewReader {
  readonly mode: 'real' | 'mock';

  /** Reads the full public review log and per-seller counters at the latest or given height. */
  readSnapshot(options?: ReadSnapshotOptions): Promise<MidnightSnapshot>;

  /** Reads one seller's public counters (zeros if not registered). */
  getSellerState(sellerKey: Hex32, options?: ReadSnapshotOptions): Promise<MidnightSellerState>;

  /** Reads the sorted public review log at the latest or given height. */
  readReviewLog(options?: ReadSnapshotOptions): Promise<ReviewLogEntry[]>;
}

/** Empty counters returned for sellers not yet registered on Midnight. */
export const EMPTY_SELLER_STATE: MidnightSellerState = {
  registered: false,
  deliveryCount: 0,
  reviewCount: 0,
  ratingSum: 0,
};
