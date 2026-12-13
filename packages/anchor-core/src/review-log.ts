/**
 * The review log: the public list of reviews on Midnight, in the exact form the anchor fingerprints.
 * One entry per review record in the VerifiedBuyers contract (`reviews` map, keyed by nullifier).
 */
import { isHex32, type Hex32 } from '@trusttag/shared';
import { z } from 'zod';

/** Version of the anchor format. Bump it (and the domain tags) if anything below changes. */
export const ANCHOR_FORMAT_VERSION = 1;

/** One public review record, exactly as stored on Midnight. No buyer data. */
export interface ReviewLogEntry {
  sellerKey: Hex32;
  nullifier: Hex32;
  reviewHash: Hex32;
  rating: number;
}

const Hex32String = z.string().refine(isHex32, 'Expected 64 lowercase hex characters');

/** zod schema for one review log entry. */
export const ReviewLogEntrySchema = z.object({
  sellerKey: Hex32String,
  nullifier: Hex32String,
  reviewHash: Hex32String,
  rating: z.number().int().min(1).max(5),
});

/** Domain tag at the start of every leaf, so a leaf can never be confused with another hash. */
export const LEAF_TAG = `trusttag:anchor:leaf:v${ANCHOR_FORMAT_VERSION}`;

/** The exact text that is hashed for one entry: `tag|sellerKey|nullifier|reviewHash|rating`. */
export function canonicalEntry(entry: ReviewLogEntry): string {
  const valid = ReviewLogEntrySchema.parse(entry);
  return [LEAF_TAG, valid.sellerKey, valid.nullifier, valid.reviewHash, String(valid.rating)].join('|');
}

/**
 * Returns the entries in the one order everybody uses: by nullifier, ascending.
 * Throws if two entries share a nullifier (impossible on Midnight, so it means bad input).
 */
export function sortReviewLog(entries: readonly ReviewLogEntry[]): ReviewLogEntry[] {
  const sorted = [...entries].sort((a, b) => (a.nullifier < b.nullifier ? -1 : a.nullifier > b.nullifier ? 1 : 0));
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i]?.nullifier === sorted[i - 1]?.nullifier) {
      throw new Error(`Duplicate nullifier in review log: ${sorted[i]?.nullifier}`);
    }
  }
  return sorted;
}

/** Keeps only one seller's entries (sellerKey = sellerKeyFromSlug(slug) from @trusttag/shared). */
export function entriesForSeller(entries: readonly ReviewLogEntry[], sellerKey: Hex32): ReviewLogEntry[] {
  return entries.filter((entry) => entry.sellerKey === sellerKey);
}
