import { hashReview, sellerKeyFromSlug } from '@trusttag/shared';
import type { ReviewLogEntry } from '../src/index.js';

/** Demo seller from docs/INTERFACES.md §10. */
export const NIMMI = sellerKeyFromSlug('nimmis-batiks');
export const OTHER = sellerKeyFromSlug('other-shop');

/** Makes a valid entry with a predictable nullifier (one hex digit repeated). */
export function entry(digit: string, rating: number, text: string, sellerKey = NIMMI): ReviewLogEntry {
  const sellerSlug = sellerKey === NIMMI ? 'nimmis-batiks' : 'other-shop';
  return {
    sellerKey,
    nullifier: digit.repeat(64),
    reviewHash: hashReview({ sellerSlug, rating, text }),
    rating,
  };
}

/** Three reviews, deliberately out of nullifier order. */
export const LOG: ReviewLogEntry[] = [
  entry('c', 4, 'Good, a bit late'),
  entry('a', 5, 'Lovely saree!'),
  entry('b', 3, 'OK', OTHER),
];
