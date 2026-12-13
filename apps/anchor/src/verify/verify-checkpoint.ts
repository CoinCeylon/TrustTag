/**
 * Independent checkpoint verification engine.
 * Re-reads Midnight at the checkpoint's block height, recomputes the Merkle root,
 * and compares it against the Cardano witness transaction.
 */
import {
  checkCheckpoint,
  inclusionProof,
  verifyInclusion,
  type CheckpointCheck,
  type InclusionProof,
  type ReviewLogEntry,
} from '@trusttag/anchor-core';
import { hashReview, type Hex32 } from '@trusttag/shared';
import type { AnchoredCheckpoint, CardanoAnchorStore } from '../cardano/types.js';
import type { MidnightReviewReader } from '../midnight/types.js';

/** Result of checking one specific review's inclusion in a verified checkpoint. */
export interface ReviewInclusionCheck {
  nullifier: Hex32;
  found: boolean;
  verified: boolean;
  entry: ReviewLogEntry | null;
  proof: InclusionProof | null;
}

/** Complete diagnostic outcome of verifying a Cardano checkpoint against Midnight. */
export interface VerifyCheckpointResult {
  ok: boolean;
  reason: string;
  anchored: AnchoredCheckpoint | null;
  check: CheckpointCheck | null;
  midnightBlockHash: Hex32 | null;
  inclusion?: ReviewInclusionCheck;
}

/** Inputs for verifyCheckpoint. */
export interface VerifyCheckpointOptions {
  midnight: MidnightReviewReader;
  cardano: CardanoAnchorStore;
  /** Verify a specific Cardano transaction hash; omit to verify the latest checkpoint. */
  txId?: string;
  /** Filter latest checkpoint lookup to a single Midnight contract address. */
  contractAddress?: string;
  /** Optional review nullifier to also verify Merkle inclusion for. */
  nullifier?: Hex32;
}

/** Recomputes the review log fingerprint on Midnight and compares it with the Cardano checkpoint. */
export async function verifyCheckpoint(options: VerifyCheckpointOptions): Promise<VerifyCheckpointResult> {
  const anchored = options.txId
    ? await options.cardano.getCheckpointByTx(options.txId)
    : await options.cardano.getLatestCheckpoint(options.contractAddress);

  if (!anchored) {
    return {
      ok: false,
      reason: options.txId
        ? `No valid TrustTag anchor checkpoint (metadata label 7374) found in Cardano tx ${options.txId}.`
        : 'No TrustTag anchor checkpoints found on Cardano.',
      anchored: null,
      check: null,
      midnightBlockHash: null,
    };
  }

  const { checkpoint } = anchored;
  const snapshot = await options.midnight.readSnapshot({ blockHeight: checkpoint.h });
  const check = checkCheckpoint(checkpoint, snapshot.entries);

  let inclusion: ReviewInclusionCheck | undefined;
  if (options.nullifier) {
    const entry = snapshot.entries.find((item) => item.nullifier === options.nullifier) ?? null;
    const proof = inclusionProof(snapshot.entries, options.nullifier);
    const verified = entry !== null && proof !== null && verifyInclusion(entry, proof, checkpoint.r);
    inclusion = {
      nullifier: options.nullifier,
      found: entry !== null,
      verified,
      entry,
      proof,
    };
  }

  if (!check.ok) {
    return {
      ok: false,
      reason: `Fingerprint mismatch at Midnight block ${checkpoint.h}: expected ${check.expectedRoot} (${check.expectedCount} reviews), recomputed ${check.actualRoot} (${check.actualCount} reviews).`,
      anchored,
      check,
      midnightBlockHash: snapshot.blockHash,
      ...(inclusion ? { inclusion } : {}),
    };
  }

  if (inclusion && !inclusion.verified) {
    return {
      ok: false,
      reason: `Checkpoint matches Midnight block ${checkpoint.h}, but nullifier ${inclusion.nullifier} is not included in it.`,
      anchored,
      check,
      midnightBlockHash: snapshot.blockHash,
      inclusion,
    };
  }

  return {
    ok: true,
    reason: `Verified: Cardano tx ${anchored.ref.txId} matches Midnight block ${checkpoint.h} (${check.actualCount} reviews).`,
    anchored,
    check,
    midnightBlockHash: snapshot.blockHash,
    ...(inclusion ? { inclusion } : {}),
  };
}

/** Checks that a review's displayed text matches the on-chain reviewHash from Midnight. */
export function verifyReviewTextHash(input: {
  entry: ReviewLogEntry;
  sellerSlug: string;
  text: string;
}): { ok: boolean; expectedHash: Hex32; actualHash: Hex32 } {
  const actualHash = hashReview({
    sellerSlug: input.sellerSlug,
    rating: input.entry.rating,
    text: input.text,
  });
  return {
    ok: actualHash === input.entry.reviewHash,
    expectedHash: input.entry.reviewHash,
    actualHash,
  };
}
