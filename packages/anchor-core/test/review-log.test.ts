import { describe, expect, it } from 'vitest';
import { canonicalEntry, entriesForSeller, LEAF_TAG, ReviewLogEntrySchema, sortReviewLog } from '../src/index.js';
import { entry, LOG, NIMMI, OTHER } from './fixtures.js';

describe('review log', () => {
  it('builds the canonical text as tag|sellerKey|nullifier|reviewHash|rating', () => {
    const e = entry('a', 5, 'Lovely saree!');
    expect(canonicalEntry(e)).toBe(`${LEAF_TAG}|${NIMMI}|${'a'.repeat(64)}|${e.reviewHash}|5`);
    expect(LEAF_TAG).toBe('trusttag:anchor:leaf:v1');
  });

  it('rejects malformed entries', () => {
    expect(() => canonicalEntry({ ...entry('a', 5, 'x'), rating: 6 })).toThrow();
    expect(() => canonicalEntry({ ...entry('a', 5, 'x'), nullifier: 'A'.repeat(64) })).toThrow();
    expect(ReviewLogEntrySchema.safeParse({ ...entry('a', 5, 'x'), sellerKey: '0x12' }).success).toBe(false);
  });

  it('sorts by nullifier without changing the input', () => {
    const sorted = sortReviewLog(LOG);
    expect(sorted.map((e) => e.nullifier[0])).toEqual(['a', 'b', 'c']);
    expect(LOG.map((e) => e.nullifier[0])).toEqual(['c', 'a', 'b']);
  });

  it('refuses duplicate nullifiers', () => {
    expect(() => sortReviewLog([entry('a', 5, 'x'), entry('a', 4, 'y')])).toThrow(/Duplicate nullifier/);
  });

  it('filters one seller', () => {
    expect(entriesForSeller(LOG, NIMMI)).toHaveLength(2);
    expect(entriesForSeller(LOG, OTHER)).toHaveLength(1);
  });
});
