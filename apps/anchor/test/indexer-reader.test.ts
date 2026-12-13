import { sellerKeyFromSlug, TrustTagError } from '@trusttag/shared';
import { describe, expect, it, vi } from 'vitest';
import { createIndexerReader } from '../src/index.js';
import { buildSampleContractStateHex } from './contract-helper.js';

const CONTRACT_ADDR = 'd56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd';
const BLOCK_HASH = 'a'.repeat(64);

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('createIndexerReader', () => {
  it('pins to head block height and decodes the contract state', async () => {
    const sample = await buildSampleContractStateHex();
    const calls: Array<{ query: string; variables?: Record<string, unknown> }> = [];
    const fetchFn: typeof fetch = vi.fn(async (_url, init) => {
      const payload = JSON.parse(String(init?.body)) as { query: string; variables?: Record<string, unknown> };
      calls.push(payload);
      if (payload.query.includes('HeadBlock')) {
        return jsonResponse({ data: { block: { height: 500, hash: BLOCK_HASH } } });
      }
      return jsonResponse({
        data: {
          block: { height: 500, hash: BLOCK_HASH },
          contract: { state: sample.stateHex },
        },
      });
    });

    const reader = createIndexerReader({
      network: 'preview',
      indexerUrl: 'https://indexer.example/graphql',
      contractAddress: CONTRACT_ADDR,
      fetchFn,
      retryDelayMs: 1,
    });

    const snapshot = await reader.readSnapshot();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.variables).toEqual({ address: CONTRACT_ADDR, offset: { height: 500 } });
    expect(snapshot.blockHeight).toBe(500);
    expect(snapshot.entries).toHaveLength(1);
    expect(snapshot.sellers[sample.sellerKey]?.deliveryCount).toBe(2);
  });

  it('queries a specific historical block height in a single request', async () => {
    const sample = await buildSampleContractStateHex();
    const fetchFn: typeof fetch = vi.fn(async () =>
      jsonResponse({
        data: {
          block: { height: 420, hash: BLOCK_HASH },
          contract: { state: sample.stateHex },
        },
      }),
    );

    const reader = createIndexerReader({
      network: 'preview',
      indexerUrl: 'https://indexer.example/graphql',
      contractAddress: CONTRACT_ADDR,
      fetchFn,
      retryDelayMs: 1,
    });

    const log = await reader.readReviewLog({ blockHeight: 420 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(log).toHaveLength(1);

    const unknownSeller = await reader.getSellerState(sellerKeyFromSlug('unknown-shop'), { blockHeight: 420 });
    expect(unknownSeller).toEqual({ registered: false, deliveryCount: 0, reviewCount: 0, ratingSum: 0 });
  });

  it('throws CHAIN_UNAVAILABLE when the contract is not deployed at that height', async () => {
    const fetchFn: typeof fetch = vi.fn(async () =>
      jsonResponse({
        data: {
          block: { height: 1, hash: BLOCK_HASH },
          contract: null,
        },
      }),
    );
    const reader = createIndexerReader({
      network: 'preview',
      indexerUrl: 'https://indexer.example/graphql',
      contractAddress: CONTRACT_ADDR,
      fetchFn,
      retries: 0,
    });

    await expect(reader.readSnapshot({ blockHeight: 1 })).rejects.toMatchObject({
      name: 'TrustTagError',
      code: 'CHAIN_UNAVAILABLE',
    });
  });

  it('retries transient HTTP 503 responses and succeeds when the indexer recovers', async () => {
    const sample = await buildSampleContractStateHex();
    let attempts = 0;
    const fetchFn: typeof fetch = vi.fn(async () => {
      attempts += 1;
      if (attempts === 1) return jsonResponse({ error: 'busy' }, 503);
      return jsonResponse({
        data: {
          block: { height: 500, hash: BLOCK_HASH },
          contract: { state: sample.stateHex },
        },
      });
    });

    const reader = createIndexerReader({
      network: 'preview',
      indexerUrl: 'https://indexer.example/graphql',
      contractAddress: CONTRACT_ADDR,
      fetchFn,
      retries: 2,
      retryDelayMs: 1,
    });

    const snapshot = await reader.readSnapshot({ blockHeight: 500 });
    expect(attempts).toBe(2);
    expect(snapshot.blockHeight).toBe(500);
  });

  it('does not retry HTTP 400 errors and throws CHAIN_UNAVAILABLE', async () => {
    const fetchFn: typeof fetch = vi.fn(async () => jsonResponse({ error: 'bad query' }, 400));
    const reader = createIndexerReader({
      network: 'preview',
      indexerUrl: 'https://indexer.example/graphql',
      contractAddress: CONTRACT_ADDR,
      fetchFn,
      retries: 2,
      retryDelayMs: 1,
    });

    await expect(reader.readSnapshot({ blockHeight: 10 })).rejects.toBeInstanceOf(TrustTagError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
