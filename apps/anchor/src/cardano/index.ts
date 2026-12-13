/**
 * Cardano anchor store entry point.
 * Picks disabled, mock, or real Cardano Preprod mode from environment variables.
 */
import { TrustTagError } from '@trusttag/shared';
import { createDisabledCardanoStore } from './disabled-store.js';
import { MockCardanoAnchorStore } from './mock-store.js';
import { createRealCardanoStore } from './real-store.js';
import type { CardanoAnchorStore } from './types.js';

export * from './disabled-store.js';
export * from './mock-store.js';
export * from './real-store.js';
export * from './types.js';

/** Default path for the file-backed mock Cardano store when USE_MOCK_CARDANO=true. */
export const DEFAULT_MOCK_CARDANO_FILE = '.anchor-mock-cardano.json';

/** Creates a CardanoAnchorStore from environment variables (disabled -> mock -> real Preprod). */
export function createCardanoAnchorStore(env: NodeJS.ProcessEnv = process.env): CardanoAnchorStore {
  if (env.ENABLE_ANCHOR === 'false' || env.ENABLE_CARDANO === 'false') {
    return createDisabledCardanoStore();
  }
  if (env.USE_MOCK_CARDANO === 'true') {
    const filePath = env.MOCK_CARDANO_FILE === 'memory' ? undefined : (env.MOCK_CARDANO_FILE ?? DEFAULT_MOCK_CARDANO_FILE);
    return new MockCardanoAnchorStore(filePath ? { filePath } : {});
  }
  const network = (env.CARDANO_NETWORK ?? 'preprod').toLowerCase();
  if (network !== 'preprod') {
    throw new TrustTagError('VALIDATION_FAILED', `Refusing non-preprod Cardano network: ${network}. Testnet only.`);
  }
  return createRealCardanoStore({
    mnemonic: env.CARDANO_ANCHOR_MNEMONIC?.trim() || env.CARDANO_OPERATOR_MNEMONIC?.trim() || undefined,
    anchorAddress: env.CARDANO_ANCHOR_ADDRESS?.trim() || undefined,
    blockfrostProjectId: env.BLOCKFROST_PROJECT_ID?.trim() || undefined,
    koiosBaseUrl: env.KOIOS_PREPROD_URL?.trim() || undefined,
  });
}
