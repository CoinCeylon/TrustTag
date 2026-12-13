/**
 * Midnight review reader entry point.
 * Picks mock or live Preview indexer from env; swap for @trusttag/midnight-client once P2 lands it.
 */
import {
  createIndexerReader,
  DEFAULT_MIDNIGHT_CONTRACT_ADDRESS,
  DEFAULT_MIDNIGHT_INDEXER_URL,
  DEFAULT_MIDNIGHT_NETWORK,
} from './indexer-reader.js';
import { MockMidnightReader } from './mock-reader.js';
import type { MidnightReviewReader } from './types.js';

export * from './decode-ledger.js';
export * from './indexer-reader.js';
export * from './mock-reader.js';
export * from './types.js';

/** Creates a MidnightReviewReader from environment variables (mock when USE_MOCK_MIDNIGHT=true). */
export function createMidnightReader(env: NodeJS.ProcessEnv = process.env): MidnightReviewReader {
  if (env.USE_MOCK_MIDNIGHT === 'true') {
    if (env.MOCK_MIDNIGHT_LEDGER_FILE) {
      return MockMidnightReader.fromFile(env.MOCK_MIDNIGHT_LEDGER_FILE);
    }
    return new MockMidnightReader({
      network: env.MIDNIGHT_NETWORK ?? 'mock',
      contractAddress: env.MIDNIGHT_CONTRACT_ADDRESS ?? DEFAULT_MIDNIGHT_CONTRACT_ADDRESS,
    });
  }
  return createIndexerReader({
    network: env.MIDNIGHT_NETWORK ?? DEFAULT_MIDNIGHT_NETWORK,
    indexerUrl: env.MIDNIGHT_INDEXER_URL ?? DEFAULT_MIDNIGHT_INDEXER_URL,
    contractAddress: env.MIDNIGHT_CONTRACT_ADDRESS ?? DEFAULT_MIDNIGHT_CONTRACT_ADDRESS,
  });
}
