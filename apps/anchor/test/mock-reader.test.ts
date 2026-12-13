import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashReview, sellerKeyFromSlug, TrustTagError } from '@trusttag/shared';
import { describe, expect, it } from 'vitest';
import { createMidnightReader, MockMidnightReader } from '../src/index.js';

const NIMMI = sellerKeyFromSlug('nimmis-batiks');

describe('MockMidnightReader', () => {
  it('tracks deliveries, reviews and historical snapshots', async () => {
    const mock = new MockMidnightReader();
    const hReg = mock.registerSeller(NIMMI);
    mock.addDelivery(NIMMI);
    const hDel = mock.addDelivery(NIMMI);

    const reviewHash = hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Great!' });
    const hRev = mock.addReview({
      sellerKey: NIMMI,
      nullifier: 'a'.repeat(64),
      reviewHash,
      rating: 5,
    });

    expect((await mock.readReviewLog({ blockHeight: hReg })).length).toBe(0);
    expect((await mock.getSellerState(NIMMI, { blockHeight: hDel })).deliveryCount).toBe(2);
    expect((await mock.getSellerState(NIMMI, { blockHeight: hDel })).reviewCount).toBe(0);

    const latest = await mock.readSnapshot();
    expect(latest.blockHeight).toBe(hRev);
    expect(latest.entries).toHaveLength(1);
    expect(latest.sellers[NIMMI]).toEqual({
      registered: true,
      deliveryCount: 2,
      reviewCount: 1,
      ratingSum: 5,
    });
  });

  it('rejects duplicate nullifiers with PASS_ALREADY_USED', () => {
    const mock = new MockMidnightReader();
    const review = {
      sellerKey: NIMMI,
      nullifier: 'b'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 4, text: 'Nice' }),
      rating: 4,
    };
    mock.addReview(review);
    expect(() => mock.addReview(review)).toThrow(TrustTagError);
  });

  it('loads from a JSON snapshot file', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'trusttag-mock-midnight-'));
    try {
      const file = path.join(dir, 'ledger.json');
      writeFileSync(
        file,
        JSON.stringify({
          network: 'mock',
          blockHeight: 42,
          sellers: {
            [NIMMI]: { registered: true, deliveryCount: 3, reviewCount: 1, ratingSum: 5 },
          },
          entries: [
            {
              sellerKey: NIMMI,
              nullifier: 'c'.repeat(64),
              reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Fast delivery' }),
              rating: 5,
            },
          ],
        }),
      );

      const reader = createMidnightReader({ USE_MOCK_MIDNIGHT: 'true', MOCK_MIDNIGHT_LEDGER_FILE: file });
      expect(reader.mode).toBe('mock');
      const snap = await reader.readSnapshot();
      expect(snap.blockHeight).toBe(42);
      expect(snap.entries).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('switches between mock and real based on USE_MOCK_MIDNIGHT', () => {
    expect(createMidnightReader({ USE_MOCK_MIDNIGHT: 'true' }).mode).toBe('mock');
    expect(createMidnightReader({ USE_MOCK_MIDNIGHT: 'false' }).mode).toBe('real');
    expect(createMidnightReader({}).mode).toBe('real');
  });
});
