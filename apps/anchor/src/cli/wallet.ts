/**
 * CLI helper for the anchor's Cardano Preprod wallet.
 * Prints the Preprod address for CARDANO_ANCHOR_MNEMONIC, or generates a fresh test wallet with --new.
 */
import { derivePreprodAddress, generatePreprodWallet } from '../cardano/real-store.js';
import { loadRootEnv } from '../env.js';
import { logError, logInfo } from '../logger.js';

async function main(): Promise<void> {
  loadRootEnv();
  const wantsNew = process.argv.includes('--new');
  const existing = process.env.CARDANO_ANCHOR_MNEMONIC ?? process.env.CARDANO_OPERATOR_MNEMONIC;

  if (!wantsNew && existing) {
    const address = await derivePreprodAddress(existing);
    logInfo('Cardano Preprod anchor wallet address:', { address });
    return;
  }

  const created = await generatePreprodWallet();
  logInfo('Generated new Cardano Preprod test wallet (testnet only; never commit the mnemonic).');
  logInfo(`CARDANO_ANCHOR_ADDRESS=${created.address}`);
  logInfo(`CARDANO_ANCHOR_MNEMONIC="${created.mnemonic}"`);
}

main().catch((err) => {
  logError('wallet command failed', { message: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
});
