/**
 * Real-mode browser reads (docs/INTERFACES.md §4c): straight from the Midnight indexer, no
 * TrustTag server in between, so the Verify panel doesn't have to trust us. Loaded by
 * browser.ts with a dynamic import, so mock-mode pages never download the contract runtime.
 */
import { TrustTagError, isHex32, type Hex32 } from "@trusttag/shared";
import { requireEnv, type RealReaderConfig } from "./config.js";
import { createRealMidnightReader, type RealMidnightReader } from "./reader.js";
import type {
  MidnightReviewRecord,
  MidnightSellerState,
  OnChainSellerVerificationData,
} from "../types.js";

/** The NEXT_PUBLIC_ copies of the reader settings (INTERFACES §8). Values only, no secrets. */
export type PublicMidnightEnv = Record<string, string | undefined>;

/** Reads the browser's reader settings, naming any missing NEXT_PUBLIC_ variable. */
export function readBrowserReaderConfig(
  env: PublicMidnightEnv,
): RealReaderConfig {
  const contractAddress = requireEnv(
    env,
    "NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS",
  );
  if (!isHex32(contractAddress)) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS must be 64 lowercase hex characters.",
    );
  }
  return {
    network: requireEnv(env, "NEXT_PUBLIC_MIDNIGHT_NETWORK"),
    indexerUrl: requireEnv(env, "NEXT_PUBLIC_MIDNIGHT_INDEXER_URL"),
    indexerWsUrl: requireEnv(env, "NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL"),
    contractAddress,
  };
}

function checkSellerKey(sellerKey: string): void {
  if (!isHex32(sellerKey)) {
    throw new TrustTagError(
      "VALIDATION_FAILED",
      "sellerKey must be 64 lowercase hex characters.",
    );
  }
}

/** The three browser reads over one reader, so the review order is replayed once per page. */
export interface BrowserReads {
  readSellerState(sellerKey: Hex32): Promise<MidnightSellerState>;
  readReviews(sellerKey: Hex32): Promise<MidnightReviewRecord[]>;
  readSellerOnChain(sellerKey: Hex32): Promise<OnChainSellerVerificationData>;
}

/** Builds the real browser reads over a reader (tests pass a fake one). */
export function createBrowserReads(
  config: RealReaderConfig,
  reader: RealMidnightReader = createRealMidnightReader(config),
): BrowserReads {
  async function readSellerState(
    sellerKey: Hex32,
  ): Promise<MidnightSellerState> {
    checkSellerKey(sellerKey);
    return reader.getSellerState(sellerKey);
  }
  async function readReviews(
    sellerKey: Hex32,
  ): Promise<MidnightReviewRecord[]> {
    checkSellerKey(sellerKey);
    return (await reader.listReviews()).filter(
      (r) => r.sellerKey === sellerKey,
    );
  }
  return {
    readSellerState,
    readReviews,
    async readSellerOnChain(sellerKey) {
      const [state, reviews] = await Promise.all([
        readSellerState(sellerKey),
        readReviews(sellerKey),
      ]);
      return {
        state,
        reviewHashes: reviews.map((r) => r.reviewHash),
        network: config.network,
        contractAddress: config.contractAddress,
      };
    },
  };
}
