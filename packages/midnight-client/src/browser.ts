/**
 * @trusttag/midnight-client/browser (docs/INTERFACES.md §4c). Used by P5's review page and
 * P3's Verify panel. readSellerOnChain is the v1.1 name P3's merged VerifyPanel already calls.
 * Never imports the server entry. Mode from NEXT_PUBLIC_USE_MOCK_MIDNIGHT. Mock reads use the
 * server's mock route; real reads go straight to the Midnight indexer, loading the contract
 * runtime only then (dynamic import), so mock pages stay light.
 */
import {
  type Hex32,
  type SubmitReviewResult,
  type SubmitStage,
} from "@trusttag/shared";
import {
  readReviewsViaServer,
  readSellerOnChainViaServer,
  readSellerStateViaServer,
  submitReviewViaServer,
  type BrowserApiConfig,
  type SubmitReviewInput,
} from "./mock/mock-browser.js";
import type { BrowserReads } from "./real/browser-impl.js";
import type {
  MidnightReviewRecord,
  MidnightSellerState,
  OnChainSellerVerificationData,
} from "./types.js";

export type {
  Hex32,
  MidnightReviewRecord,
  MidnightSellerState,
  OnChainSellerVerificationData,
  SubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
};

const DEFAULT_API_URL = "http://localhost:4000/api";
const MOCK_PROVING_DELAY_MS = 1500;
/**
 * Proof time inside a real server-side submit: median 3.8 s of a 24.0 s review on Preview
 * (bench:preview, 5 runs, 2026-12-13). The rest is Midnight confirming the transaction.
 */
const REAL_PROVING_ESTIMATE_MS = 4_000;

/**
 * Reads the public env vars. Next.js replaces `process.env.NEXT_PUBLIC_*` at build time;
 * the try/catch covers bundlers that leave `process` undefined in the browser.
 */
function publicEnv(): { useMock: boolean; apiUrl: string } {
  try {
    return {
      useMock: process.env.NEXT_PUBLIC_USE_MOCK_MIDNIGHT === "true",
      apiUrl: process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL,
    };
  } catch {
    return { useMock: false, apiUrl: DEFAULT_API_URL };
  }
}

function apiConfig(): BrowserApiConfig & { useMock: boolean } {
  const env = publicEnv();
  return {
    useMock: env.useMock,
    apiUrl: env.apiUrl.replace(/\/+$/, ""),
    fetchFn: (...args) => fetch(...args),
    provingDelayMs: env.useMock ? MOCK_PROVING_DELAY_MS : 0,
    serverProvingEstimateMs: env.useMock ? 0 : REAL_PROVING_ESTIMATE_MS,
  };
}

/** Proves "I hold a valid review pass for this seller" and records the review on Midnight. */
export async function submitReview(
  input: SubmitReviewInput,
  onStage?: (stage: SubmitStage) => void,
): Promise<SubmitReviewResult> {
  // Decision 004 = option C: mock and real both go through the server route.
  return submitReviewViaServer(input, onStage, apiConfig());
}

let realReads: Promise<BrowserReads> | null = null;

/** The real browser reads, created once per page (the review order is replayed once). */
function real(): Promise<BrowserReads> {
  realReads ??= (async () => {
    const { createBrowserReads, readBrowserReaderConfig } =
      await import("./real/browser-impl.js");
    // Written out in full so Next.js can inline each value at build time.
    let env: Record<string, string | undefined> = {};
    try {
      env = {
        NEXT_PUBLIC_MIDNIGHT_NETWORK: process.env.NEXT_PUBLIC_MIDNIGHT_NETWORK,
        NEXT_PUBLIC_MIDNIGHT_INDEXER_URL:
          process.env.NEXT_PUBLIC_MIDNIGHT_INDEXER_URL,
        NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL:
          process.env.NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL,
        NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS:
          process.env.NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS,
      };
    } catch {
      // No `process` in this bundle: readBrowserReaderConfig names the missing variable.
    }
    return createBrowserReads(readBrowserReaderConfig(env));
  })().catch((error: unknown) => {
    realReads = null;
    throw error;
  });
  return realReads;
}

/** Seller's public counters, read straight from Midnight (mock: the server's mock ledger). */
export async function readSellerState(
  sellerKey: Hex32,
): Promise<MidnightSellerState> {
  const config = apiConfig();
  if (config.useMock) return readSellerStateViaServer(sellerKey, config);
  return (await real()).readSellerState(sellerKey);
}

/** This seller's review records in ledger order, read straight from Midnight. */
export async function readReviews(
  sellerKey: Hex32,
): Promise<MidnightReviewRecord[]> {
  const config = apiConfig();
  if (config.useMock) return readReviewsViaServer(sellerKey, config);
  return (await real()).readReviews(sellerKey);
}

/** Counters plus review hashes for the Verify panel, in one read (INTERFACES v1.1 name). */
export async function readSellerOnChain(
  sellerKey: Hex32,
): Promise<OnChainSellerVerificationData> {
  const config = apiConfig();
  if (config.useMock) return readSellerOnChainViaServer(sellerKey, config);
  return (await real()).readSellerOnChain(sellerKey);
}
