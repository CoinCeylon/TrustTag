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
  WalletSeeds,
} from "@midnightntwrk/testkit-js";
import {
  createKeystore,
  DustWallet,
  InMemoryTransactionHistoryStorage,
  mergeWalletEntries,
  ShieldedWallet,
  UnshieldedWallet,
  WalletEntrySchema,
  WalletFacade as Facade,
  type UnshieldedKeystore,
} from "@midnightntwrk/wallet-sdk";
import { isHex32, TrustTagError } from "@trusttag/shared";
import type { Logger } from "pino";
import { WebSocket } from "ws";
import {
  readRealReaderConfig,
  requireEnv,
  type RealReaderConfig,
} from "./config.js";
import {
  forgetWalletState,
  loadWalletState,
  saveWalletState,
  walletStatePath,
  type SavedWalletState,
} from "./wallet-state.js";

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
  const builder =
    FluentWalletBuilder.forEnvironment(env).withDustOptions(dustOptions);
  const internals = builder as unknown as BuilderInternals;
  // Skip old ledger-8 DUST history so a fresh sync is much faster (as in P1's script).
  internals.config["skipLedgerV8DustHistory"] = true;

  const statePath = walletStatePath(config.network, config.operatorSeedHex);
  const saved = await loadWalletState(statePath);
  let built: BuiltWallet | null = null;
  if (saved) {
    try {
      built = await restoreWallet(internals, dustOptions, saved, config);
      logger.info(`Restored operator wallet state saved at ${saved.savedAt}`);
    } catch {
      logger.warn(
        "Saved wallet state could not be restored; syncing from scratch",
      );
      await forgetWalletState(statePath);
    }
  }
  const { wallet, seeds, keystore } =
    built ??
    ((await builder
      .withSeed(config.operatorSeedHex)
      .buildWithoutStarting()) as BuiltWallet);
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
  await saveOperatorWalletState(provider, config, logger);
  return provider;
}

/** What the wallet builder makes; the same shape whether fresh or restored. */
interface BuiltWallet {
  wallet: WalletFacade;
  seeds: WalletSeeds;
  keystore: UnshieldedKeystore;
}

/** The builder's settings, which testkit keeps private but restoring needs. */
interface BuilderInternals {
  config: Record<string, unknown>;
  networkId: Parameters<typeof createKeystore>[1];
}

/** Rebuilds the three wallet parts from saved state, exactly as testkit builds fresh ones. */
async function restoreWallet(
  internals: BuilderInternals,
  dustOptions: DustWalletOptions,
  saved: SavedWalletState,
  config: OperatorConfig,
): Promise<BuiltWallet> {
  type FacadeConfig = Parameters<typeof Facade.init>[0]["configuration"];
  const walletConfig = internals.config as unknown as FacadeConfig;
  const seeds = WalletSeeds.fromMasterSeed(config.operatorSeedHex);
  const keystore = createKeystore(
    { kind: "schnorr", secret: seeds.unshielded },
    internals.networkId,
  );
  const dustConfig = {
    ...walletConfig,
    costParameters: {
      ledgerParams: dustOptions.ledgerParams,
      additionalFeeOverhead: dustOptions.additionalFeeOverhead,
      feeBlocksMargin: dustOptions.feeBlocksMargin,
    },
  };
  const unshieldedConfig = {
    ...walletConfig,
    txHistoryStorage: new InMemoryTransactionHistoryStorage(
      WalletEntrySchema,
      mergeWalletEntries,
    ),
  };
  const wallet = await Facade.init({
    configuration: walletConfig,
    shielded: () =>
      ShieldedWallet(walletConfig as never).restore(saved.shielded),
    unshielded: () =>
      UnshieldedWallet(unshieldedConfig as never).restore(saved.unshielded),
    dust: () => DustWallet(dustConfig as never).restore(saved.dust),
  } as never);
  return { wallet: wallet as unknown as WalletFacade, seeds, keystore };
}

/** Saves the operator wallet's synced state (best effort: a failure only costs a slower restart). */
export async function saveOperatorWalletState(
  provider: MidnightWalletProvider,
  config: OperatorConfig,
  logger: Logger,
): Promise<void> {
  try {
    const wallet = provider.wallet as unknown as {
      shielded: { serializeState(): Promise<string> | string };
      unshielded: { serializeState(): Promise<string> | string };
      dust: { serializeState(): Promise<string> | string };
    };
    const [shielded, unshielded, dust] = await Promise.all([
      wallet.shielded.serializeState(),
      wallet.unshielded.serializeState(),
      wallet.dust.serializeState(),
    ]);
    await saveWalletState(
      walletStatePath(config.network, config.operatorSeedHex),
      { shielded, unshielded, dust },
    );
  } catch {
    logger.warn(
      "Could not save the operator wallet state; the next start will sync again",
    );
  }
}

/** Wires wallet, indexer, proof server and zk keys together for Midnight.js. */
export function buildProviders(
  wallet: MidnightWalletProvider,
  config: OperatorConfig,
  logger?: Logger,
): MidnightProviders {
  const zkConfigProvider = new NodeZkConfigProvider(contractAssetsDir());
  return {
    privateStateProvider: inMemoryPrivateStateProvider(),
    publicDataProvider: indexerPublicDataProvider(
      config.indexerUrl,
      config.indexerWsUrl,
    ),
    zkConfigProvider,
    proofProvider: timedProofs(
      httpClientProofProvider(config.proofServerUrl, zkConfigProvider),
      logger,
    ),
    walletProvider: wallet,
    midnightProvider: wallet,
    config: { networkId: config.network, ttlSeconds: 3600 },
  } as unknown as MidnightProviders;
}

/**
 * Wraps the proof provider so each proof's duration is logged as `proofMs` (no inputs, no
 * outputs: only the time). Used to tune the browser's 'proving' stage and the bench command.
 */
export function timedProofs<T extends object>(provider: T, logger?: Logger): T {
  if (!logger) return provider;
  return new Proxy(provider, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver);
      if (property !== "proveTx" || typeof value !== "function") return value;
      return async (...args: unknown[]) => {
        const started = Date.now();
        try {
          return await (value as (...a: unknown[]) => Promise<unknown>).apply(
            target,
            args,
          );
        } finally {
          logger.info({ proofMs: Date.now() - started }, "proof finished");
        }
      };
    },
  });
}
