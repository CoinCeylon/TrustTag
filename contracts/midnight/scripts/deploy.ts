// Deploys VerifiedBuyers to Midnight Preprod, prints the address, and writes it into the root .env.
// Needs MIDNIGHT_OPERATOR_SEED (funded with tNIGHT), the Midnight URLs, and a running proof server.
// Run: pnpm --filter @trusttag/midnight-contract run deploy
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deployContract } from "@midnightntwrk/midnight-js-contracts";
import { httpClientProofProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { NodeZkConfigProvider } from "@midnightntwrk/midnight-js-node-zk-config-provider";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import {
  inMemoryPrivateStateProvider,
  type MidnightWalletProvider,
} from "@midnightntwrk/testkit-js";
import type { MidnightProviders } from "@midnightntwrk/midnight-js-types";
import { pino } from "pino";
import { WebSocket } from "ws";
import { Contract } from "../managed/contract/index.js";
import { ZERO_KEY, witnesses } from "../src/witnesses.js";
import { readDeployConfig, type DeployConfig } from "./deploy-config.js";
import { startOperatorWallet } from "./operator-wallet.js";

const PACKAGE_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const ROOT_ENV_FILE = path.resolve(PACKAGE_DIR, "../../.env");
const ZK_CONFIG_PATH = path.resolve(PACKAGE_DIR, "managed");
const PRIVATE_STATE_ID = "trusttagOperator";

const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });

// The indexer client uses GraphQL subscriptions over WebSocket.
(globalThis as { WebSocket?: unknown }).WebSocket = WebSocket;

/** Turns a 64-char hex string into bytes. */
function hexToBytes(hex: string): Uint8Array {
  const pairs = hex.match(/../g) ?? [];
  return Uint8Array.from(pairs, (pair) => parseInt(pair, 16));
}

/** Wires the wallet, indexer, proof server and zk keys together for midnight-js. */
function buildProviders(
  wallet: MidnightWalletProvider,
  config: DeployConfig,
): MidnightProviders {
  const zkConfigProvider = new NodeZkConfigProvider(ZK_CONFIG_PATH);
  return {
    privateStateProvider: inMemoryPrivateStateProvider(),
    publicDataProvider: indexerPublicDataProvider(
      config.indexer,
      config.indexerWS,
    ),
    zkConfigProvider,
    proofProvider: httpClientProofProvider(
      config.proofServer,
      zkConfigProvider,
    ),
    walletProvider: wallet,
    midnightProvider: wallet,
    config: { networkId: config.networkId, ttlSeconds: 3600 },
  } as unknown as MidnightProviders;
}

/** Sets KEY=value in the root .env, replacing the line if it already exists. */
function setEnvValue(content: string, key: string, value: string): string {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");
  return pattern.test(content)
    ? content.replace(pattern, line)
    : `${content.trimEnd()}${content.trim() ? "\n" : ""}${line}\n`;
}

/** Writes the new contract address into the root .env for everyone's local setup. */
function saveAddress(address: string): void {
  let content = existsSync(ROOT_ENV_FILE)
    ? readFileSync(ROOT_ENV_FILE, "utf8")
    : "";
  content = setEnvValue(content, "MIDNIGHT_CONTRACT_ADDRESS", address);
  content = setEnvValue(
    content,
    "NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS",
    address,
  );
  writeFileSync(ROOT_ENV_FILE, content);
}

/** Deploys the contract with the operator key = the 32 bytes of MIDNIGHT_OPERATOR_SEED. */
async function main(): Promise<void> {
  if (existsSync(ROOT_ENV_FILE)) process.loadEnvFile(ROOT_ENV_FILE);
  const config = readDeployConfig(process.env);
  logger.info(`Deploying VerifiedBuyers to '${config.networkId}'`);

  const wallet = await startOperatorWallet(logger, config);
  try {
    const compiledContract = CompiledContract.make(
      "VerifiedBuyers",
      Contract,
    ).pipe(
      CompiledContract.withWitnesses(witnesses),
      CompiledContract.withCompiledFileAssets(ZK_CONFIG_PATH),
    );
    const deployed = await deployContract(buildProviders(wallet, config), {
      compiledContract,
      privateStateId: PRIVATE_STATE_ID,
      initialPrivateState: {
        operatorSecretKey: hexToBytes(config.operatorSeedHex),
        reviewSecret: ZERO_KEY,
      },
    } as never);

    const { contractAddress, txId } = deployed.deployTxData.public;
    saveAddress(contractAddress);
    logger.info(`Contract address: ${contractAddress}`);
    logger.info(`Deploy tx ID: ${txId}`);
    logger.info(`Saved to ${ROOT_ENV_FILE}. Post the address in #interfaces.`);
  } finally {
    await wallet.stop();
  }
}

await main();
