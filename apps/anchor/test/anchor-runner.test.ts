import { verifyInclusion } from '@trusttag/anchor-core';
import { hashReview, sellerKeyFromSlug } from '@trusttag/shared';
import { describe, expect, it } from 'vitest';
import {
  createDisabledCardanoStore,
  handleAnchorRequest,
  MockCardanoAnchorStore,
  MockMidnightReader,
  runCheckpointOnce,
} from '../src/index.js';

const NIMMI = sellerKeyFromSlug('nimmis-batiks');

describe('runCheckpointOnce', () => {
  it('publishes a checkpoint, skips unchanged runs, and publishes again after a new review', async () => {
    const midnight = new MockMidnightReader();
    const cardano = new MockCardanoAnchorStore();
    const now = () => new Date('2026-12-13T08:00:00.000Z');

    const first = await runCheckpointOnce({ midnight, cardano, now });
    expect(first.status).toBe('published');
    if (first.status !== 'published') throw new Error('Expected published');
    expect(first.anchored.checkpoint.n).toBe(0);

    // Same root and count -> skipped
    const second = await runCheckpointOnce({ midnight, cardano, now });
    expect(second.status).toBe('skipped');

    // Add a review -> new root -> published
    midnight.addReview({
      sellerKey: NIMMI,
      nullifier: 'a'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Lovely!' }),
      rating: 5,
    });
    const third = await runCheckpointOnce({ midnight, cardano, now });
    expect(third.status).toBe('published');
    if (third.status !== 'published') throw new Error('Expected published');
    expect(third.anchored.checkpoint.n).toBe(1);
    expect(third.anchored.ref.txId).toBe('mock-ca-2');
  });

  it('returns disabled immediately when the anchor switch is off', async () => {
    const midnight = new MockMidnightReader();
    const cardano = createDisabledCardanoStore();
    const result = await runCheckpointOnce({ midnight, cardano });
    expect(result).toEqual({ status: 'disabled' });
  });
});

describe('handleAnchorRequest', () => {
  it('serves /health, /checkpoints/latest and verifiable /proof/:nullifier', async () => {
    const midnight = new MockMidnightReader();
    const review = {
      sellerKey: NIMMI,
      nullifier: 'b'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 4, text: 'Fast shipping' }),
      rating: 4,
    };
    midnight.addReview(review);

    const cardano = new MockCardanoAnchorStore();
    await runCheckpointOnce({ midnight, cardano });

    const health = await handleAnchorRequest('GET', '/health', { midnight, cardano });
    expect(health.status).toBe(200);
    expect(health.body).toMatchObject({ ok: true, enabled: true, midnight: 'mock', cardano: 'mock' });

    const latest = await handleAnchorRequest('GET', '/checkpoints/latest', { midnight, cardano });
    expect(latest.status).toBe(200);

    const proofRes = await handleAnchorRequest('GET', `/proof/${review.nullifier}`, { midnight, cardano });
    expect(proofRes.status).toBe(200);
    const body = proofRes.body as {
      anchored: boolean;
      latest: { checkpoint: { r: string } };
      proof: { leaf: string; steps: Array<{ sibling: string; side: 'left' | 'right' }> };
    };
    expect(body.anchored).toBe(true);
    expect(verifyInclusion(review, body.proof, body.latest.checkpoint.r)).toBe(true);

    const badRes = await handleAnchorRequest('GET', '/proof/not-a-hex32', { midnight, cardano });
    expect(badRes.status).toBe(400);

    const notFound = await handleAnchorRequest('GET', '/unknown', { midnight, cardano });
    expect(notFound.status).toBe(404);
  });
});
