/**
 * Types of the midnight-client public interface (docs/INTERFACES.md §4).
 * Shared types come from @trusttag/shared; the schemas below are not in shared on main yet.
 */
import type {
  ChainRef,
  Hex32,
  MidnightSellerState,
  ServerSubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
} from "@trusttag/shared";
import {
  Hex32Schema,
  MidnightSellerState as MidnightSellerStateSchema,
} from "@trusttag/shared";
import { z } from "zod";

export type {
  ChainRef,
  Hex32,
  MidnightSellerState,
  ServerSubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
};

/** One review as stored on the Midnight public ledger, in ledger order (index from 0). */
export const MidnightReviewRecordSchema = z.object({
  index: z.number().int().nonnegative(),
  sellerKey: Hex32Schema,
  nullifier: Hex32Schema,
  reviewHash: Hex32Schema,
  rating: z.number().int().min(1).max(5),
});
/** One review on the Midnight ledger, numbered in the order it was recorded. */
export type MidnightReviewRecord = z.infer<typeof MidnightReviewRecordSchema>;

/** Body of GET /api/dev/midnight-ledger (INTERFACES §6, mock mode only): the whole mock ledger. */
export const MidnightLedgerSnapshotSchema = z.object({
  reviews: z.array(MidnightReviewRecordSchema),
  sellers: z.array(
    z.object({ sellerKey: Hex32Schema, state: MidnightSellerStateSchema }),
  ),
});
/** The whole mock ledger as GET /api/dev/midnight-ledger returns it. */
export type MidnightLedgerSnapshot = z.infer<
  typeof MidnightLedgerSnapshotSchema
>;

/**
 * What the browser reads straight from Midnight for "Verify independently" (INTERFACES v1.1 §4b).
 * TODO: import from @trusttag/shared once P5's interfaces-v1.1 branch is merged.
 */
export interface OnChainSellerVerificationData {
  state: MidnightSellerState;
  reviewHashes?: Hex32[];
  blockHeight?: number;
  network?: string;
  contractAddress?: string;
}

/** Read-only view of the VerifiedBuyers ledger. Needs no secret. */
export interface MidnightReader {
  mode: "real" | "mock";
  contractAddress: string;
  /** Seller's public counters from the ledger. */
  getSellerState(sellerKey: Hex32): Promise<MidnightSellerState>;
  /** Review records in ledger order, starting at `fromIndex` (default 0). */
  listReviews(fromIndex?: number): Promise<MidnightReviewRecord[]>;
  /** True if the ledger has a review with this nullifier, seller and reviewHash. */
  isReviewRecorded(
    sellerKey: Hex32,
    nullifier: Hex32,
    reviewHash: Hex32,
  ): Promise<boolean>;
}

/** Operator client used by the server. Needs MIDNIGHT_OPERATOR_SEED in real mode. */
export interface MidnightClient extends MidnightReader {
  /** Registers a seller. Idempotent. */
  registerSeller(sellerKey: Hex32): Promise<ChainRef>;
  /** Adds a delivery commitment for a seller; increments their delivery count. */
  addCommitment(sellerKey: Hex32, commitment: Hex32): Promise<ChainRef>;
  /** Pure. Same hash as the Compact contract. The ONLY way to make a commitment. */
  computeCommitment(secret: Hex32, sellerKey: Hex32): Hex32;
  /** Pure. Same hash as the Compact contract. */
  computeNullifier(secret: Hex32): Hex32;
  /** Used ONLY by POST /api/midnight/submit-review. Never stores or logs the secret. */
  submitReviewServerSide(
    input: ServerSubmitReviewInput,
  ): Promise<SubmitReviewResult>;
}
