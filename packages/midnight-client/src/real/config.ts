/**
 * Settings for the real Midnight client, read from env vars that already exist in
 * docs/INTERFACES.md §8. Never reads or returns MIDNIGHT_OPERATOR_SEED (see operator-client).
 */
import { TrustTagError } from "@trusttag/shared";

/** Where the real reader finds the Midnight indexer and the VerifiedBuyers contract. */
export interface RealReaderConfig {
  network: string;
  indexerUrl: string;
  indexerWsUrl: string;
  contractAddress: string;
}

const CONTRACT_ADDRESS_PATTERN = /^[0-9a-f]{64}$/;

/** Returns the env var's trimmed value, or throws a CHAIN_UNAVAILABLE error naming it. */
export function requireEnv(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      `${name} is not set. Add it to .env (see packages/midnight-client/README.md).`,
    );
  }
  return value;
}

/** Reads the real reader settings from env, failing early with a clear message. */
export function readRealReaderConfig(env: NodeJS.ProcessEnv): RealReaderConfig {
  const contractAddress = requireEnv(env, "MIDNIGHT_CONTRACT_ADDRESS");
  if (!CONTRACT_ADDRESS_PATTERN.test(contractAddress)) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "MIDNIGHT_CONTRACT_ADDRESS must be 64 lowercase hex characters.",
    );
  }
  return {
    network: requireEnv(env, "MIDNIGHT_NETWORK"),
    indexerUrl: requireEnv(env, "MIDNIGHT_INDEXER_URL"),
    indexerWsUrl: requireEnv(env, "MIDNIGHT_INDEXER_WS_URL"),
    contractAddress,
  };
}
