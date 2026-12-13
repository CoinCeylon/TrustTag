/**
 * Real Midnight review reader backed by the public Midnight GraphQL indexer (v4).
 * Works with zero API keys on Midnight Preview and supports historical block heights.
 */
import type { ReviewLogEntry } from '@trusttag/anchor-core';
import { TrustTagError, type Hex32, type MidnightSellerState } from '@trusttag/shared';
import { z } from 'zod';
import { decodeContractStateHex } from './decode-ledger.js';
import {
  EMPTY_SELLER_STATE,
  type MidnightReviewReader,
  type MidnightSnapshot,
  type ReadSnapshotOptions,
} from './types.js';

/** Default public Midnight Preview indexer URL (no API key required). */
export const DEFAULT_MIDNIGHT_NETWORK = 'preview';
export const DEFAULT_MIDNIGHT_INDEXER_URL = 'https://indexer.preview.midnight.network/api/v4/graphql';
export const DEFAULT_MIDNIGHT_CONTRACT_ADDRESS =
  'd56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd';

/** Configuration for the GraphQL indexer reader. */
export interface IndexerReaderConfig {
  network: string;
  indexerUrl: string;
  contractAddress: string;
  /** Optional custom fetch implementation (useful in tests). */
  fetchFn?: typeof fetch;
  /** Request timeout in milliseconds (default 15000). */
  timeoutMs?: number;
  /** Number of retry attempts on transient network/5xx errors (default 2). */
  retries?: number;
  /** Base retry delay in milliseconds (default 250). */
  retryDelayMs?: number;
}

const HEAD_BLOCK_QUERY = `query HeadBlock {
  block {
    height
    hash
  }
}`;

const CONTRACT_AT_HEIGHT_QUERY = `query ContractAtHeight($address: HexEncoded!, $offset: BlockOffset!) {
  block(offset: $offset) {
    height
    hash
  }
  contract(address: $address, offset: $offset) {
    state
  }
}`;

const BlockInfoSchema = z.object({
  height: z.number().int().nonnegative(),
  hash: z.string().min(1),
});

const HeadBlockResponseSchema = z.object({
  data: z
    .object({
      block: BlockInfoSchema.nullable(),
    })
    .optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

const ContractAtHeightResponseSchema = z.object({
  data: z
    .object({
      block: BlockInfoSchema.nullable(),
      contract: z.object({ state: z.string() }).nullable(),
    })
    .optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

class NonRetryableError {
  constructor(readonly cause: TrustTagError) {}
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function postGraphql(
  config: Required<Pick<IndexerReaderConfig, 'indexerUrl' | 'fetchFn' | 'timeoutMs' | 'retries' | 'retryDelayMs'>>,
  query: string,
  variables?: Record<string, unknown>,
): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= config.retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const response = await config.fetchFn(config.indexerUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(variables ? { query, variables } : { query }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const retryable = response.status >= 500 || response.status === 429;
        const err = new TrustTagError(
          'CHAIN_UNAVAILABLE',
          `Midnight indexer HTTP ${response.status} from ${config.indexerUrl}`,
        );
        if (!retryable || attempt >= config.retries) {
          throw new NonRetryableError(err);
        }
        lastError = err;
        await sleep(config.retryDelayMs * (attempt + 1));
        continue;
      }
      return (await response.json()) as unknown;
    } catch (err) {
      if (err instanceof NonRetryableError) throw err.cause;
      lastError = err;
      if (attempt < config.retries) {
        await sleep(config.retryDelayMs * (attempt + 1));
        continue;
      }
      if (err instanceof TrustTagError) throw err;
      const message = err instanceof Error ? err.message : String(err);
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Midnight indexer request failed: ${message}`);
    } finally {
      clearTimeout(timer);
    }
  }
  const message = lastError instanceof Error ? lastError.message : String(lastError);
  throw new TrustTagError('CHAIN_UNAVAILABLE', `Midnight indexer request failed: ${message}`);
}

/** Creates a live MidnightReviewReader that queries the Midnight GraphQL indexer directly. */
export function createIndexerReader(config: IndexerReaderConfig): MidnightReviewReader {
  const transport = {
    indexerUrl: config.indexerUrl,
    fetchFn: config.fetchFn ?? globalThis.fetch,
    timeoutMs: config.timeoutMs ?? 15_000,
    retries: config.retries ?? 2,
    retryDelayMs: config.retryDelayMs ?? 250,
  };

  async function resolveHeight(requested?: number): Promise<number> {
    if (requested !== undefined) return requested;
    const raw = await postGraphql(transport, HEAD_BLOCK_QUERY);
    const parsed = HeadBlockResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected head-block payload from Midnight indexer.');
    }
    if (parsed.data.errors && parsed.data.errors.length > 0) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Midnight indexer error: ${parsed.data.errors[0]?.message}`);
    }
    const block = parsed.data.data?.block;
    if (!block) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Midnight indexer returned no head block.');
    }
    return block.height;
  }

  async function readSnapshot(options?: ReadSnapshotOptions): Promise<MidnightSnapshot> {
    const height = await resolveHeight(options?.blockHeight);
    const raw = await postGraphql(transport, CONTRACT_AT_HEIGHT_QUERY, {
      address: config.contractAddress,
      offset: { height },
    });
    const parsed = ContractAtHeightResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', 'Unexpected contract-state payload from Midnight indexer.');
    }
    if (parsed.data.errors && parsed.data.errors.length > 0) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Midnight indexer error: ${parsed.data.errors[0]?.message}`);
    }
    const block = parsed.data.data?.block;
    if (!block) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Midnight block height ${height} was not found.`);
    }
    const contract = parsed.data.data?.contract;
    if (!contract) {
      throw new TrustTagError(
        'CHAIN_UNAVAILABLE',
        `Contract ${config.contractAddress} not found at Midnight block height ${height}.`,
      );
    }
    const decoded = decodeContractStateHex(contract.state);
    return {
      network: config.network,
      contractAddress: config.contractAddress,
      blockHeight: block.height,
      blockHash: block.hash,
      entries: decoded.entries,
      sellers: decoded.sellers,
    };
  }

  return {
    mode: 'real',
    readSnapshot,
    async getSellerState(sellerKey: Hex32, options?: ReadSnapshotOptions): Promise<MidnightSellerState> {
      const snapshot = await readSnapshot(options);
      return snapshot.sellers[sellerKey] ?? { ...EMPTY_SELLER_STATE };
    },
    async readReviewLog(options?: ReadSnapshotOptions): Promise<ReviewLogEntry[]> {
      const snapshot = await readSnapshot(options);
      return snapshot.entries;
    },
  };
}
