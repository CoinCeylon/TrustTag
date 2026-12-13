/**
 * Standalone verification command (`anchor:verify`) anyone can run.
 * Reads a checkpoint from Cardano Preprod, re-reads Midnight at that exact block height,
 * recomputes the Merkle root, and exits 0 only if they match.
 *
 * Usage:
 *   pnpm --filter @trusttag/anchor anchor:verify [--tx <cardanoTxId>] [--nullifier <hex32>] [--json]
 */
import { isHex32, TrustTagError } from '@trusttag/shared';
import { createCardanoAnchorStore } from '../cardano/index.js';
import { loadRootEnv } from '../env.js';
import { logError, logInfo } from '../logger.js';
import { createMidnightReader, DEFAULT_MIDNIGHT_CONTRACT_ADDRESS } from '../midnight/index.js';
import { verifyCheckpoint } from '../verify/verify-checkpoint.js';

function readFlag(argv: readonly string[], flag: string): string | undefined {
  const index = argv.indexOf(flag);
  if (index === -1) return undefined;
  return argv[index + 1];
}

async function main(): Promise<void> {
  loadRootEnv();
  const argv = process.argv.slice(2);
  const txId = readFlag(argv, '--tx');
  const nullifier = readFlag(argv, '--nullifier');
  const asJson = argv.includes('--json');

  if (nullifier !== undefined && !isHex32(nullifier)) {
    throw new TrustTagError('VALIDATION_FAILED', '--nullifier must be 64 lowercase hex characters.');
  }

  const midnight = createMidnightReader(process.env);
  const cardano = createCardanoAnchorStore(process.env);
  const contractAddress = process.env.MIDNIGHT_CONTRACT_ADDRESS ?? DEFAULT_MIDNIGHT_CONTRACT_ADDRESS;

  const result = await verifyCheckpoint({
    midnight,
    cardano,
    txId,
    contractAddress,
    nullifier,
  });

  if (asJson) {
    logInfo(JSON.stringify(result, null, 2));
  } else {
    logInfo(result.ok ? 'VERIFIED' : 'VERIFICATION FAILED');
    logInfo(result.reason);
    if (result.anchored) {
      const { checkpoint, ref } = result.anchored;
      logInfo(`  Cardano tx:        ${ref.txId}${ref.mock ? ' (mock)' : ''}`);
      if (ref.explorerUrl) {
        logInfo(`  Explorer:          ${ref.explorerUrl}`);
      }
      logInfo(`  Midnight network:  ${checkpoint.net}`);
      logInfo(`  Midnight contract: ${checkpoint.c}`);
      logInfo(`  Midnight block:    ${checkpoint.h}`);
      logInfo(`  Anchored at:       ${checkpoint.at}`);
      if (result.check) {
        logInfo(`  Review count:      ${result.check.actualCount} (expected ${result.check.expectedCount})`);
        logInfo(`  Expected root:     ${result.check.expectedRoot}`);
        logInfo(`  Recomputed root:   ${result.check.actualRoot}`);
      }
      if (result.inclusion) {
        logInfo(
          `  Review inclusion:  ${result.inclusion.verified ? 'INCLUDED' : 'NOT INCLUDED'} (${result.inclusion.nullifier})`,
        );
      }
    }
  }

  if (!result.ok) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  logError('anchor:verify failed', { message: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
});
