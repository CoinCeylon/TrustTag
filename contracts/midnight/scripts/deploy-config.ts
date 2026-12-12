// Reads and checks the settings the deploy script needs, all from the env vars in docs/INTERFACES.md §9.
import { TrustTagError, isHex32 } from "@trusttag/shared";

/** Everything the deploy script needs to reach Midnight. */
export interface DeployConfig {
  networkId: string;
  indexer: string;
  indexerWS: string;
  node: string;
  nodeWS: string;
  proofServer: string;
  operatorSeedHex: string;
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new TrustTagError("VALIDATION_FAILED", `${name} is not set in .env`);
  }
  return value;
}

/** https://… → wss://…, http://… → ws://… (keeps any ?project_id=… query). */
export function toWebSocketUrl(url: string): string {
  return url.replace(/^http/, "ws");
}

/**
 * Builds the deploy settings from env vars. For Preprod via Blockfrost, put the project ID
 * inside the URLs, e.g. MIDNIGHT_NODE_URL=https://rpc.midnight-preprod.blockfrost.io?project_id=…
 */
export function readDeployConfig(env: NodeJS.ProcessEnv): DeployConfig {
  const operatorSeedHex = required(env, "MIDNIGHT_OPERATOR_SEED").toLowerCase();
  if (!isHex32(operatorSeedHex)) {
    throw new TrustTagError(
      "VALIDATION_FAILED",
      "MIDNIGHT_OPERATOR_SEED must be 64 hex characters",
    );
  }
  const node = required(env, "MIDNIGHT_NODE_URL");
  return {
    networkId: env.MIDNIGHT_NETWORK?.trim() || "preprod",
    indexer: required(env, "MIDNIGHT_INDEXER_URL"),
    indexerWS: required(env, "MIDNIGHT_INDEXER_WS_URL"),
    node,
    nodeWS: toWebSocketUrl(node),
    proofServer: env.PROOF_SERVER_URL?.trim() || "http://localhost:6300",
    operatorSeedHex,
  };
}
