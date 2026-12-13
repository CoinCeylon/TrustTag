/**
 * Midnight.js providers for the operator: wallet (from MIDNIGHT_OPERATOR_SEED), indexer,
 * proof server and zk keys. Same wiring as P1's tested deploy script (contracts/midnight/scripts).
 * The seed is read here only, kept in memory, and never logged.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { httpClientProofProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { NodeZkConfigProvider } from "@midnightntwrk/midnight-js-node-zk-config-provider";
import { LedgerParameters } from "@midnightntwrk/midnight-js-protocol/v9";
import type { MidnightProviders } from "@midnightntwrk/midnight-js-types";
import {
  FluentWalletBuilder,
  inMemoryPrivateStateProvider,
  MidnightWalletProvider,
  syncWallet,
  waitForFunds,
  type DustWalletOptions,
  type EnvironmentConfiguration,
  type WalletSeeds,
} from "@midnightntwrk/testkit-js";
import type { UnshieldedKeystore } from "@midnightntwrk/wallet-sdk";
import { isHex32, TrustTagError } from "@trusttag/shared";
import type { Logger } from "pino";
import { WebSocket } from "ws";
import {
  readRealReaderConfig,
  requireEnv,
  type RealReaderConfig,
} from "./config.js";

/** Everything the operator client needs. `operatorSeedHex` is secret: never log this object. */
export interface OperatorConfig extends RealReaderConfig {
  nodeUrl: string;
  nodeWsUrl: string;
  proofServerUrl: string;
  operatorSeedHex: string;
}

/** Reads the operator settings from env; fails early, naming the variable, never echoing the seed. */
export function readOperatorConfig(env: NodeJS.ProcessEnv): OperatorConfig {
  const operatorSeedHex = requireEnv(
    env,
    "MIDNIGHT_OPERATOR_SEED",
  ).toLowerCase();
  if (!isHex32(operatorSeedHex)) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "MIDNIGHT_OPERATOR_SEED must be 64 hex characters.",
    );
  }
  const nodeUrl = requireEnv(env, "MIDNIGHT_NODE_URL");
  return {
    ...readRealReaderConfig(env),
    nodeUrl,
    nodeWsUrl: nodeUrl.replace(/^http/, "ws"),
    proofServerUrl: env.PROOF_SERVER_URL?.trim() || "http://localhost:6300",
    operatorSeedHex,
  };
}

/** Folder with P1's compiled zk config (keys + zkir), resolved through the package entry point. */
export function contractAssetsDir(): string {
  const entry = fileURLToPath(
    import.meta.resolve("@trusttag/midnight-contract"),
  );
  return path.resolve(path.dirname(entry), "..");
}

type WalletFacade = Parameters<typeof MidnightWalletProvider.withWallet>[2];
const SYNC_TIMEOUT_MS = 30 * 60 * 1000;

/** Builds, syncs and funds the operator wallet (same steps as P1's operator-wallet.ts). */
export async function startOperatorWallet(
  logger: Logger,
  config: OperatorConfig,
): Promise<MidnightWalletProvider> {
  // The Midnight.js indexer and wallet clients use WebSockets (P1 sets the same global).
  (globalThis as { WebSocket?: unknown }).WebSocket = WebSocket;
  const env: EnvironmentConfiguration = {
    walletNetworkId: config.network,
    networkId: config.network,
    indexer: config.indexerUrl,
    indexerWS: config.indexerWsUrl,
    node: config.nodeUrl,
    nodeWS: config.nodeWsUrl,
    proofServer: config.proofServerUrl,
    faucet: "",
  };
  const dustOptions: DustWalletOptions = {
    ledgerParams: LedgerParameters.initialParameters(),
    additionalFeeOverhead: 1_000n,
    feeBlocksMargin: 5,
  };
  const builder = FluentWalletBuilder.forEnvironment(env);
  // Skip old ledger-8 DUST history so a fresh sync is much faster (as in P1's script).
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
  logger.info(`Operator wallet address: ${keystore.getBech32Address()}`);
  await provider.start(false);
  logger.info("Syncing operator wallet (the first sync can take minutes)...");
  await syncWallet(provider.wallet, 1_000, SYNC_TIMEOUT_MS);
  await waitForFunds(provider.wallet, env, false, provider.unshieldedKeystore);
  logger.info("Operator wallet ready");
  return provider;
}

/** Wires wallet, indexer, proof server and zk keys together for Midnight.js. */
export function buildProviders(
  wallet: MidnightWalletProvider,
  config: OperatorConfig,
): MidnightProviders {
  const zkConfigProvider = new NodeZkConfigProvider(contractAssetsDir());
  return {
    privateStateProvider: inMemoryPrivateStateProvider(),
    publicDataProvider: indexerPublicDataProvider(
      config.indexerUrl,
      config.indexerWsUrl,
    ),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(
      config.proofServerUrl,
      zkConfigProvider,
    ),
    walletProvider: wallet,
    midnightProvider: wallet,
    config: { networkId: config.network, ttlSeconds: 3600 },
  } as unknown as MidnightProviders;
}
