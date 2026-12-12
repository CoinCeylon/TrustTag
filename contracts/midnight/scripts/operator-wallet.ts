// Builds and funds the operator's Midnight wallet (the one that pays for the deploy).
import { LedgerParameters } from "@midnightntwrk/midnight-js-protocol/v9";
import {
  FluentWalletBuilder,
  MidnightWalletProvider,
  syncWallet,
  waitForFunds,
  type DustWalletOptions,
  type EnvironmentConfiguration,
  type WalletSeeds,
} from "@midnightntwrk/testkit-js";
import type { UnshieldedKeystore } from "@midnightntwrk/wallet-sdk";
import type { Logger } from "pino";
import type { DeployConfig } from "./deploy-config.js";

type WalletFacade = Parameters<typeof MidnightWalletProvider.withWallet>[2];

const SYNC_TIMEOUT_MS = 3 * 60 * 60 * 1000; // the first Preprod sync can take hours

/** Turns the deploy settings into the shape the wallet SDK wants. */
export function toEnvironment(config: DeployConfig): EnvironmentConfiguration {
  return {
    walletNetworkId: config.networkId,
    networkId: config.networkId,
    indexer: config.indexer,
    indexerWS: config.indexerWS,
    node: config.node,
    nodeWS: config.nodeWS,
    proofServer: config.proofServer,
    faucet: "",
  };
}

/** Builds the operator wallet from its seed, syncs it, and waits until it can pay fees (DUST). */
export async function startOperatorWallet(
  logger: Logger,
  config: DeployConfig,
): Promise<MidnightWalletProvider> {
  const env = toEnvironment(config);
  const dustOptions: DustWalletOptions = {
    ledgerParams: LedgerParameters.initialParameters(),
    additionalFeeOverhead: 1_000n,
    feeBlocksMargin: 5,
  };
  const builder = FluentWalletBuilder.forEnvironment(env);
  // Skip the old ledger-8 DUST history so a fresh Preprod wallet syncs much faster
  // (same trick as Midnight's example-hello-world).
  (builder as unknown as { config: Record<string, unknown> }).config[
    "skipLedgerV8DustHistory"
  ] = true;
  const { wallet, seeds, keystore } = (await builder
    .withDustOptions(dustOptions)
    .withSeed(config.operatorSeedHex)
    .buildWithoutStarting()) as {
    wallet: WalletFacade;
    seeds: WalletSeeds;
    keystore: UnshieldedKeystore;
  };
  const provider = await MidnightWalletProvider.withWallet(
    logger,
    env,
    wallet,
    seeds,
    keystore,
  );

  logger.info(`Operator address: ${keystore.getBech32Address()}`);
  await provider.start(false);
  logger.info(
    "Syncing wallet (the first sync on a network can take a long time)...",
  );
  await syncWallet(provider.wallet, 1_000, SYNC_TIMEOUT_MS);
  // Registers tNIGHT for DUST generation if needed, then waits for funds.
  const night = await waitForFunds(
    provider.wallet,
    env,
    false,
    provider.unshieldedKeystore,
  );
  logger.info(`Wallet ready, tNIGHT balance: ${night}`);
  return provider;
}
