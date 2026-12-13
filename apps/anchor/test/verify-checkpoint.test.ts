import { buildCheckpoint } from '@trusttag/anchor-core';
import { hashReview, sellerKeyFromSlug } from '@trusttag/shared';
import { describe, expect, it } from 'vitest';
import {
  MockCardanoAnchorStore,
  MockMidnightReader,
  runCheckpointOnce,
  verifyCheckpoint,
  verifyReviewTextHash,
} from '../src/index.js';

const NIMMI = sellerKeyFromSlug('nimmis-batiks');

describe('verifyCheckpoint', () => {
  it('verifies a valid checkpoint and single-review inclusion at historical height', async () => {
    const midnight = new MockMidnightReader();
    const firstReview = {
      sellerKey: NIMMI,
      nullifier: 'a'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Lovely saree!' }),
      rating: 5,
    };
    midnight.addReview(firstReview);

    const cardano = new MockCardanoAnchorStore();
    const published = await runCheckpointOnce({ midnight, cardano });
    if (published.status !== 'published') throw new Error('Expected published');

    // Add a later review after the checkpoint; verification must still match the earlier block height
    const laterReview = {
      sellerKey: NIMMI,
      nullifier: 'b'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 4, text: 'Good quality' }),
      rating: 4,
    };
    midnight.addReview(laterReview);

    const okResult = await verifyCheckpoint({
      midnight,
      cardano,
      txId: published.anchored.ref.txId,
      nullifier: firstReview.nullifier,
    });
    expect(okResult.ok).toBe(true);
    expect(okResult.check?.ok).toBe(true);
    expect(okResult.inclusion?.verified).toBe(true);

    // Later review was not in the earlier checkpoint
    const missingLater = await verifyCheckpoint({
      midnight,
      cardano,
      txId: published.anchored.ref.txId,
      nullifier: laterReview.nullifier,
    });
    expect(missingLater.ok).toBe(false);
    expect(missingLater.inclusion?.found).toBe(false);
  });

  it('catches a tampered checkpoint root or count', async () => {
    const midnight = new MockMidnightReader();
    const review = {
      sellerKey: NIMMI,
      nullifier: 'c'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Authentic' }),
      rating: 5,
    };
    const height = midnight.addReview(review);

    const cardano = new MockCardanoAnchorStore();
    const fakeCheckpoint = buildCheckpoint({
      midnightNetwork: 'mock',
      contractAddress: (await midnight.readSnapshot()).contractAddress,
      blockHeight: height,
      entries: [], // deliberately wrong log
      at: new Date('2026-12-13T08:00:00.000Z'),
    });
    await cardano.publishCheckpoint(fakeCheckpoint);

    const result = await verifyCheckpoint({ midnight, cardano });
    expect(result.ok).toBe(false);
    expect(result.check?.ok).toBe(false);
    expect(result.check?.expectedCount).toBe(0);
    expect(result.check?.actualCount).toBe(1);
  });

  it('reports missing checkpoints cleanly', async () => {
    const midnight = new MockMidnightReader();
    const cardano = new MockCardanoAnchorStore();
    const result = await verifyCheckpoint({ midnight, cardano, txId: 'mock-ca-999' });
    expect(result.ok).toBe(false);
    expect(result.anchored).toBeNull();
  });
});

describe('verifyReviewTextHash', () => {
  it('matches genuine text and detects tampered text', () => {
    const review = {
      sellerKey: NIMMI,
      nullifier: 'd'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Fast delivery!' }),
      rating: 5,
    };
    expect(verifyReviewTextHash({ entry: review, sellerSlug: 'nimmis-batiks', text: '  Fast delivery!  ' }).ok).toBe(
      true,
    );
    expect(verifyReviewTextHash({ entry: review, sellerSlug: 'nimmis-batiks', text: 'Edited text' }).ok).toBe(false);
  });
});
