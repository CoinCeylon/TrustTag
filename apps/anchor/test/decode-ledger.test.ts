import { merkleRoot } from '@trusttag/anchor-core';
import { TrustTagError } from '@trusttag/shared';
import { describe, expect, it } from 'vitest';
import { decodeContractStateHex } from '../src/index.js';
import { buildSampleContractStateHex } from './contract-helper.js';

describe('decodeContractStateHex', () => {
  it('decodes sellers, counters and reviews from a serialized VerifiedBuyers state', async () => {
    const sample = await buildSampleContractStateHex();
    const decoded = decodeContractStateHex(sample.stateHex);

    expect(decoded.sellers[sample.sellerKey]).toEqual({
      registered: true,
      deliveryCount: 2,
      reviewCount: 1,
      ratingSum: 5,
    });
    expect(decoded.entries).toEqual([
      {
        sellerKey: sample.sellerKey,
        nullifier: sample.nullifier,
        reviewHash: sample.reviewHash,
        rating: 5,
      },
    ]);
    expect(merkleRoot(decoded.entries)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('accepts an optional 0x prefix', async () => {
    const sample = await buildSampleContractStateHex();
    const decoded = decodeContractStateHex(`0x${sample.stateHex}`);
    expect(decoded.entries).toHaveLength(1);
  });

  it('rejects non-hex strings with CHAIN_UNAVAILABLE', () => {
    expect(() => decodeContractStateHex('not-hex!')).toThrow(TrustTagError);
    try {
      decodeContractStateHex('not-hex!');
    } catch (err) {
      expect((err as TrustTagError).code).toBe('CHAIN_UNAVAILABLE');
    }
  });

  it('rejects corrupt contract state bytes with CHAIN_UNAVAILABLE', () => {
    expect(() => decodeContractStateHex('deadbeef')).toThrow(TrustTagError);
  });
});
