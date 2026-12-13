import { buildCheckpoint, inclusionProof } from '@trusttag/anchor-core';
import { hashReview, sellerKeyFromSlug } from '@trusttag/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  computeRatingAverage,
  verifySellerIndependently,
} from '../../web/src/components/verify-independently.js';
import {
  fetchAndVerifyReviewAnchor,
  fetchLatestAnchorCheckpoint,
} from '../../web/src/optional/anchor-client.js';
import { getAnchorApiUrl, isAnchorEnabled } from '../../web/src/optional/anchor-config.js';
import { checkOneWayRule } from '../src/index.js';

const NIMMI = sellerKeyFromSlug('nimmis-batiks');
const CONTRACT = 'd56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd';

function makeReview(id: string, rating: number, text: string) {
  return {
    id,
    sellerSlug: 'nimmis-batiks',
    rating,
    text,
    reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating, text }),
  };
}

describe('verifySellerIndependently (core trust page panel)', () => {
  it('returns verified when counts, rating average and every review text match Midnight', async () => {
    const r1 = makeReview('rev-1', 5, 'Lovely saree!');
    const r2 = makeReview('rev-2', 4, 'Quick delivery');

    const report = await verifySellerIndependently({
      summary: {
        sellerSlug: 'nimmis-batiks',
        ratingAverage: 4.5,
        reviewCount: 2,
        verifiedDeliveryCount: 3,
      },
      reviews: [r1, r2],
      readSellerOnChain: async (sellerKey) => {
        expect(sellerKey).toBe(NIMMI);
        return {
          network: 'preview',
          contractAddress: CONTRACT,
          blockHeight: 517800,
          state: { registered: true, deliveryCount: 3, reviewCount: 2, ratingSum: 9 },
          reviewHashes: [r1.reviewHash, r2.reviewHash],
        };
      },
    });

    expect(report.overall).toBe('verified');
    expect(report.deliveries?.match).toBe(true);
    expect(report.reviews?.match).toBe(true);
    expect(report.ratingAverage?.match).toBe(true);
    expect(report.reviewChecks.every((c) => c.ok && c.foundOnChain)).toBe(true);
  });

  it('flags mismatch if a server edits a review text or inflates delivery counts', async () => {
    const r1 = makeReview('rev-1', 5, 'Lovely saree!');
    const tamperedReview = { ...r1, text: 'Server altered this review!' };

    const report = await verifySellerIndependently({
      summary: {
        sellerSlug: 'nimmis-batiks',
        ratingAverage: 5,
        reviewCount: 1,
        verifiedDeliveryCount: 10, // inflated vs chain's 2
      },
      reviews: [tamperedReview],
      readSellerOnChain: async () => ({
        state: { registered: true, deliveryCount: 2, reviewCount: 1, ratingSum: 5 },
        reviewHashes: [r1.reviewHash],
      }),
    });

    expect(report.overall).toBe('mismatch');
    expect(report.deliveries?.match).toBe(false);
    expect(report.reviewChecks[0]?.textMatchesHash).toBe(false);
    expect(report.reviewChecks[0]?.ok).toBe(false);
  });

  it('flags mismatch if a review displayed on the page is absent from Midnight', async () => {
    const fakeReview = makeReview('rev-fake', 5, 'Never happened on chain');
    const report = await verifySellerIndependently({
      summary: {
        sellerSlug: 'nimmis-batiks',
        ratingAverage: 5,
        reviewCount: 1,
        verifiedDeliveryCount: 1,
      },
      reviews: [fakeReview],
      readSellerOnChain: async () => ({
        state: { registered: true, deliveryCount: 1, reviewCount: 1, ratingSum: 5 },
        reviewHashes: [], // absent on chain
      }),
    });

    expect(report.overall).toBe('mismatch');
    expect(report.reviewChecks[0]?.textMatchesHash).toBe(true);
    expect(report.reviewChecks[0]?.foundOnChain).toBe(false);
  });

  it('returns unavailable cleanly if Midnight cannot be reached', async () => {
    const report = await verifySellerIndependently({
      summary: {
        sellerSlug: 'nimmis-batiks',
        ratingAverage: null,
        reviewCount: 0,
        verifiedDeliveryCount: 0,
      },
      reviews: [],
      readSellerOnChain: async () => {
        throw new Error('Network offline');
      },
    });

    expect(report.overall).toBe('unavailable');
    expect(report.errorMessage).toContain('Network offline');
    expect(computeRatingAverage(0, 0)).toBeNull();
    expect(computeRatingAverage(14, 3)).toBe(4.7);
  });
});

describe('optional Cardano anchor browser client', () => {
  const entry = {
    sellerKey: NIMMI,
    nullifier: 'a'.repeat(64),
    reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Lovely saree!' }),
    rating: 5,
  };
  const checkpoint = buildCheckpoint({
    midnightNetwork: 'preview',
    contractAddress: CONTRACT,
    blockHeight: 517800,
    entries: [entry],
    at: new Date('2026-12-13T08:00:00.000Z'),
  });
  const ref = {
    chain: 'cardano' as const,
    txId: 'a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6',
    explorerUrl: 'https://preprod.cexplorer.io/tx/a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6',
    mock: false,
  };

  it('makes zero network calls when NEXT_PUBLIC_ENABLE_ANCHOR is off', async () => {
    const fetchFn = vi.fn();
    expect(isAnchorEnabled({ NEXT_PUBLIC_ENABLE_ANCHOR: 'false' })).toBe(false);
    expect(isAnchorEnabled({})).toBe(false);
    expect(isAnchorEnabled({ NEXT_PUBLIC_ENABLE_ANCHOR: 'true' })).toBe(true);
    expect(getAnchorApiUrl({ NEXT_PUBLIC_ANCHOR_API_URL: 'http://localhost:4100/' })).toBe('http://localhost:4100');

    expect(await fetchLatestAnchorCheckpoint({ env: { NEXT_PUBLIC_ENABLE_ANCHOR: 'false' }, fetchFn })).toBeNull();
    expect(
      (await fetchAndVerifyReviewAnchor(entry, { env: { NEXT_PUBLIC_ENABLE_ANCHOR: 'false' }, fetchFn })).anchored,
    ).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('validates the latest checkpoint and verifies single-review inclusion locally in the browser', async () => {
    const proof = inclusionProof([entry], entry.nullifier);
    const fetchFn: typeof fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/checkpoints/latest')) {
        return new Response(JSON.stringify({ latest: { checkpoint, ref } }), { status: 200 });
      }
      return new Response(JSON.stringify({ anchored: true, latest: { checkpoint, ref }, proof }), { status: 200 });
    });

    const env = { NEXT_PUBLIC_ENABLE_ANCHOR: 'true', NEXT_PUBLIC_ANCHOR_API_URL: 'http://anchor.local' };
    const latest = await fetchLatestAnchorCheckpoint({ env, fetchFn });
    expect(latest?.checkpoint.r).toBe(checkpoint.r);

    const verified = await fetchAndVerifyReviewAnchor(entry, { env, fetchFn });
    expect(verified.anchored).toBe(true);
    expect(verified.verifiedInBrowser).toBe(true);

    // Tampering with the review rating locally fails the browser inclusion check
    const tampered = await fetchAndVerifyReviewAnchor({ ...entry, rating: 1 }, { env, fetchFn });
    expect(tampered.verifiedInBrowser).toBe(false);
    expect(tampered.anchored).toBe(false);
  });

  it('keeps the core VerifyPanel strictly free of anchor imports', () => {
    const result = checkOneWayRule(new URL('../../..', import.meta.url).pathname);
    expect(result.ok).toBe(true);
    expect(result.violations).toEqual([]);
  });
});
