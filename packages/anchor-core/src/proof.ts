/**
 * Inclusion proofs: show that one review is part of a checkpoint without sending the whole log.
 * Used by the "Anchored on Cardano" tag next to each review.
 */
import type { Hex32 } from '@trusttag/shared';
import { leafHash, nextLevel, nodeHash } from './merkle.js';
import { sortReviewLog, type ReviewLogEntry } from './review-log.js';

/** One step of a proof: the sibling hash and which side it sits on. */
export interface ProofStep {
  sibling: Hex32;
  side: 'left' | 'right';
}

/** Everything needed to recompute the root from one entry. */
export interface InclusionProof {
  leaf: Hex32;
  steps: ProofStep[];
}

/** Builds the proof for the review with this nullifier, or null if it isn't in the log. */
export function inclusionProof(entries: readonly ReviewLogEntry[], nullifier: Hex32): InclusionProof | null {
  const sorted = sortReviewLog(entries);
  let index = sorted.findIndex((entry) => entry.nullifier === nullifier);
  if (index < 0) return null;

  let level = sorted.map(leafHash);
  const leaf = level[index] as Hex32;
  const steps: ProofStep[] = [];
  while (level.length > 1) {
    const isRight = index % 2 === 1;
    const sibling = level[isRight ? index - 1 : index + 1];
    if (sibling !== undefined) steps.push({ sibling, side: isRight ? 'left' : 'right' });
    level = nextLevel(level);
    index = Math.floor(index / 2);
  }
  return { leaf, steps };
}

/** Recomputes the root from a proof. */
export function rootFromProof(proof: InclusionProof): Hex32 {
  return proof.steps.reduce<Hex32>(
    (hash, step) => (step.side === 'left' ? nodeHash(step.sibling, hash) : nodeHash(hash, step.sibling)),
    proof.leaf,
  );
}

/** True if this entry is part of the log whose fingerprint is `root`. */
export function verifyInclusion(entry: ReviewLogEntry, proof: InclusionProof, root: Hex32): boolean {
  return proof.leaf === leafHash(entry) && rootFromProof(proof) === root;
}
