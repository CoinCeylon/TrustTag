/**
 * @trusttag/midnight-client/browser (docs/INTERFACES.md §4c). Used by P5's review page and
 * P3's Verify panel. Browser-safe: never imports the server entry or the contract runtime.
 * Mode from NEXT_PUBLIC_USE_MOCK_MIDNIGHT; server address from NEXT_PUBLIC_API_URL.
 */
import {
  TrustTagError,
  type Hex32,
  type SubmitReviewResult,
  type SubmitStage,
} from "@trusttag/shared";
import {
  readSellerOnChainViaServer,
  submitReviewViaServer,
  type BrowserApiConfig,
  type SubmitReviewInput,
} from "./mock/mock-browser.js";
import type { OnChainSellerVerificationData } from "./types.js";

export type {
  Hex32,
  OnChainSellerVerificationData,
  SubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
};

const DEFAULT_API_URL = "http://localhost:4000/api";
const MOCK_PROVING_DELAY_MS = 1500;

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

/** Reads one seller's public state straight from Midnight (mock: the server's mock ledger). */
export async function readSellerOnChain(
  sellerKey: Hex32,
): Promise<OnChainSellerVerificationData> {
  const config = apiConfig();
  if (config.useMock) return readSellerOnChainViaServer(sellerKey, config);
  throw new TrustTagError(
    "CHAIN_UNAVAILABLE",
    "Reading Midnight directly from the browser is not built yet (P2 step 4).",
  );
}
