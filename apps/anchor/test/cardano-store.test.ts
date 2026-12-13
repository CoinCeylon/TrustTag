import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ANCHOR_METADATA_LABEL, buildCheckpoint } from '@trusttag/anchor-core';
import { hashReview, sellerKeyFromSlug, TrustTagError } from '@trusttag/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  cardanoPreprodExplorerTxUrl,
  createCardanoAnchorStore,
  createDisabledCardanoStore,
  createRealCardanoStore,
  MockCardanoAnchorStore,
} from '../src/index.js';

const CONTRACT = 'd56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd';
const NIMMI = sellerKeyFromSlug('nimmis-batiks');

const SAMPLE_CHECKPOINT = buildCheckpoint({
  midnightNetwork: 'preview',
  contractAddress: CONTRACT,
  blockHeight: 500,
  entries: [
    {
      sellerKey: NIMMI,
      nullifier: 'a'.repeat(64),
      reviewHash: hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Great!' }),
      rating: 5,
    },
  ],
  at: new Date('2026-12-13T08:00:00.000Z'),
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('disabled Cardano store', () => {
  it('turns writes into null and reads into empty results', async () => {
    const store = createDisabledCardanoStore();
    expect(store.mode).toBe('disabled');
    expect(await store.publishCheckpoint(SAMPLE_CHECKPOINT)).toBeNull();
    expect(await store.listCheckpoints()).toEqual([]);
    expect(await store.getLatestCheckpoint()).toBeNull();
    expect(await store.getCheckpointByTx('abc')).toBeNull();
    expect(store.explorerTxUrl('tx1')).toBe('https://preprod.cexplorer.io/tx/tx1');
  });
});

describe('MockCardanoAnchorStore', () => {
  it('persists checkpoints to a JSON file and reads them newest-first', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'trusttag-mock-cardano-'));
    try {
      const filePath = path.join(dir, 'checkpoints.json');
      const writer = new MockCardanoAnchorStore({ filePath });
      const first = await writer.publishCheckpoint(SAMPLE_CHECKPOINT);
      const second = await writer.publishCheckpoint({ ...SAMPLE_CHECKPOINT, h: 600, at: '2026-12-13T09:00:00.000Z' });

      expect(first.ref).toEqual({ chain: 'cardano', txId: 'mock-ca-1', explorerUrl: null, mock: true });
      expect(second.ref.txId).toBe('mock-ca-2');

      const reader = new MockCardanoAnchorStore({ filePath });
      const latest = await reader.getLatestCheckpoint(CONTRACT);
      expect(latest?.ref.txId).toBe('mock-ca-2');
      expect((await reader.listCheckpoints(CONTRACT)).map((r) => r.ref.txId)).toEqual(['mock-ca-2', 'mock-ca-1']);
      expect((await reader.getCheckpointByTx('mock-ca-1'))?.checkpoint.h).toBe(500);
      expect(await reader.getLatestCheckpoint('0'.repeat(64))).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('createRealCardanoStore', () => {
  it('reads checkpoints from Koios Preprod metadata and ignores non-anchor metadata', async () => {
    const tx1 = '1'.repeat(64);
    const tx2 = '2'.repeat(64);
    const fetchFn: typeof fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/address_txs')) {
        return jsonResponse([
          { tx_hash: tx1, block_height: 5500001 },
          { tx_hash: tx2, block_height: 5500002 },
        ]);
      }
      if (target.endsWith('/tx_metadata')) {
        return jsonResponse([
          { tx_hash: tx1, metadata: { [String(ANCHOR_METADATA_LABEL)]: SAMPLE_CHECKPOINT } },
          { tx_hash: tx2, metadata: { '7373': { t: 'delivery' } } },
        ]);
      }
      return jsonResponse([], 404);
    });

    const store = createRealCardanoStore({
      anchorAddress: 'addr_test1qqexample',
      fetchFn,
    });

    const list = await store.listCheckpoints(CONTRACT);
    expect(list).toHaveLength(1);
    expect(list[0]?.ref).toEqual({
      chain: 'cardano',
      txId: tx1,
      explorerUrl: cardanoPreprodExplorerTxUrl(tx1),
      mock: false,
    });
    expect(list[0]?.blockHeight).toBe(5500001);

    const byTx = await store.getCheckpointByTx(tx1);
    expect(byTx?.checkpoint).toEqual(SAMPLE_CHECKPOINT);
  });

  it('reads checkpoints from Blockfrost when BLOCKFROST_PROJECT_ID is provided', async () => {
    const tx1 = '3'.repeat(64);
    const fetchFn: typeof fetch = vi.fn(async (url, init) => {
      expect((init?.headers as Record<string, string>)?.project_id).toBe('preprodTestKey');
      const target = String(url);
      if (target.includes(`/metadata/txs/labels/${ANCHOR_METADATA_LABEL}`)) {
        return jsonResponse([
          { tx_hash: tx1, json_metadata: SAMPLE_CHECKPOINT },
          { tx_hash: '4'.repeat(64), json_metadata: { bad: true } },
        ]);
      }
      if (target.includes(`/txs/${tx1}/metadata`)) {
        return jsonResponse([{ label: String(ANCHOR_METADATA_LABEL), json_metadata: SAMPLE_CHECKPOINT }]);
      }
      return jsonResponse({}, 404);
    });

    const store = createRealCardanoStore({
      blockfrostProjectId: 'preprodTestKey',
      fetchFn,
    });

    const latest = await store.getLatestCheckpoint(CONTRACT);
    expect(latest?.ref.txId).toBe(tx1);
    expect((await store.getCheckpointByTx(tx1))?.checkpoint.r).toBe(SAMPLE_CHECKPOINT.r);
  });

  it('publishes using custom submitter and returns a Preprod explorer link', async () => {
    const txHash = 'f'.repeat(64);
    const store = createRealCardanoStore({
      submitCheckpointTx: async () => txHash,
    });
    const published = await store.publishCheckpoint(SAMPLE_CHECKPOINT);
    expect(published?.ref).toEqual({
      chain: 'cardano',
      txId: txHash,
      explorerUrl: `https://preprod.cexplorer.io/tx/${txHash}`,
      mock: false,
    });
  });

  it('falls back to the default Koios Preprod URL when koiosBaseUrl or blockfrostProjectId is an empty string', async () => {
    const requestedUrls: string[] = [];
    const fetchFn: typeof fetch = vi.fn(async (url) => {
      requestedUrls.push(String(url));
      return jsonResponse([]);
    });

    const store = createRealCardanoStore({
      anchorAddress: 'addr_test1qqexample',
      koiosBaseUrl: '   ',
      blockfrostProjectId: '',
      fetchFn,
    });
    expect(await store.listCheckpoints(CONTRACT)).toEqual([]);
    expect(requestedUrls[0]).toBe('https://preprod.koios.rest/api/v1/address_txs');
  });

  it('throws CHAIN_UNAVAILABLE when publishing without a mnemonic', async () => {
    const store = createRealCardanoStore({});
    await expect(store.publishCheckpoint(SAMPLE_CHECKPOINT)).rejects.toMatchObject({
      name: 'TrustTagError',
      code: 'CHAIN_UNAVAILABLE',
    });
  });
});

describe('createCardanoAnchorStore', () => {
  it('selects disabled, mock, or real mode and rejects mainnet', () => {
    expect(createCardanoAnchorStore({ ENABLE_ANCHOR: 'false' }).mode).toBe('disabled');
    expect(createCardanoAnchorStore({ ENABLE_CARDANO: 'false' }).mode).toBe('disabled');
    expect(createCardanoAnchorStore({ USE_MOCK_CARDANO: 'true', MOCK_CARDANO_FILE: 'memory' }).mode).toBe('mock');
    expect(createCardanoAnchorStore({}).mode).toBe('real');
    expect(() => createCardanoAnchorStore({ CARDANO_NETWORK: 'mainnet' })).toThrow(TrustTagError);
  });
});
