/**
 * Browser functions that talk to TrustTag's server routes (docs/INTERFACES.md §4c, §6):
 * POST /midnight/submit-review and, in mock mode, GET /dev/midnight-ledger.
 * Browser-safe: no Node APIs, no contract runtime. Never logs the secret.
 */
import {
  isHex32,
  SubmitReviewResult as SubmitReviewResultSchema,
  TrustTagError,
  type Hex32,
  type SubmitReviewResult,
  type SubmitStage,
} from "@trusttag/shared";
import {
  MidnightLedgerSnapshotSchema,
  type MidnightLedgerSnapshot,
  type MidnightReviewRecord,
  type MidnightSellerState,
  type OnChainSellerVerificationData,
} from "../types.js";
import { sellerReviewsIn, sellerStateIn } from "./ledger-snapshot.js";

/** Where and how the browser functions reach the server. */
export interface BrowserApiConfig {
  apiUrl: string;
  fetchFn: typeof fetch;
  /** Pause in the 'proving' stage so the UI can show it (mock: 1500 ms). */
  provingDelayMs: number;
  /**
   * Real mode (Decision 004 = C): the server proves and submits inside one request. Stay on
   * 'proving' for about this long, then show 'submitting' until the answer comes. 0 = off.
   */
  serverProvingEstimateMs?: number;
}

/** Input of submitReview: everything the proof needs, nothing about the buyer. */
export interface SubmitReviewInput {
  sellerKey: Hex32;
  secret: Hex32;
  rating: number;
  reviewHash: Hex32;
}

const OFFLINE_MESSAGE =
  "Could not reach TrustTag. Check your connection and try again.";

/** Sends the review to POST /midnight/submit-review, reporting progress. Never throws. */
export async function submitReviewViaServer(
  input: SubmitReviewInput,
  onStage: ((stage: SubmitStage) => void) | undefined,
  config: BrowserApiConfig,
): Promise<SubmitReviewResult> {
  onStage?.("preparing");
  const problem = checkInput(input);
  if (problem) return { status: "error", message: problem };

  onStage?.("proving");
  if (config.provingDelayMs > 0) await sleep(config.provingDelayMs);

  const estimate = config.serverProvingEstimateMs ?? 0;
  let submittingShown = false;
  const showSubmitting = (): void => {
    if (!submittingShown) onStage?.("submitting");
    submittingShown = true;
  };
  if (estimate <= 0) showSubmitting();
  const timer = estimate > 0 ? setTimeout(showSubmitting, estimate) : undefined;
  let response: Response;
  try {
    response = await config.fetchFn(`${config.apiUrl}/midnight/submit-review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    return { status: "error", message: OFFLINE_MESSAGE };
  } finally {
    clearTimeout(timer);
  }
  showSubmitting();

  onStage?.("confirming");
  const body = await readJson(response);
  if (!response.ok) {
    return { status: "error", message: errorMessage(body, response.status) };
  }
  const parsed = SubmitReviewResultSchema.safeParse(body);
  return parsed.success
    ? parsed.data
    : { status: "error", message: "Unexpected answer from TrustTag." };
}

/** Fetches the whole mock ledger from GET /dev/midnight-ledger (mock mode only). */
export async function fetchLedgerSnapshot(
  config: Pick<BrowserApiConfig, "apiUrl" | "fetchFn">,
): Promise<MidnightLedgerSnapshot> {
  let response: Response;
  try {
    response = await config.fetchFn(`${config.apiUrl}/dev/midnight-ledger`);
  } catch {
    throw new TrustTagError("CHAIN_UNAVAILABLE", OFFLINE_MESSAGE);
  }
  const body = await readJson(response);
  if (!response.ok) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      errorMessage(body, response.status),
    );
  }
  const parsed = MidnightLedgerSnapshotSchema.safeParse(body);
  if (!parsed.success) {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "Unexpected answer from TrustTag.",
    );
  }
  return parsed.data;
}

/** One seller's public counters from the mock ledger. */
export async function readSellerStateViaServer(
  sellerKey: Hex32,
  config: BrowserApiConfig,
): Promise<MidnightSellerState> {
  checkSellerKey(sellerKey);
  return sellerStateIn(await fetchLedgerSnapshot(config), sellerKey);
}

/** One seller's review records from the mock ledger, in ledger order. */
export async function readReviewsViaServer(
  sellerKey: Hex32,
  config: BrowserApiConfig,
): Promise<MidnightReviewRecord[]> {
  checkSellerKey(sellerKey);
  return sellerReviewsIn(await fetchLedgerSnapshot(config), sellerKey);
}

/** Counters plus review hashes for P3's Verify panel (v1.1 shape), from one ledger read. */
export async function readSellerOnChainViaServer(
  sellerKey: Hex32,
  config: BrowserApiConfig,
): Promise<OnChainSellerVerificationData> {
  checkSellerKey(sellerKey);
  const snapshot = await fetchLedgerSnapshot(config);
  return {
    state: sellerStateIn(snapshot, sellerKey),
    reviewHashes: sellerReviewsIn(snapshot, sellerKey).map((r) => r.reviewHash),
    network: "mock",
    contractAddress: "mock",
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

/** Returns a plain-English problem with the input, or null. Never mentions the secret's value. */
function checkInput(input: SubmitReviewInput): string | null {
  if (!isHex32(input.secret))
    return "This review link is damaged or incomplete.";
  if (!isHex32(input.sellerKey) || !isHex32(input.reviewHash)) {
    return "Something went wrong preparing your review.";
  }
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    return "Rating must be between 1 and 5";
  }
  return null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Pulls the message out of the INTERFACES §6 error shape, or describes the status. */
function errorMessage(body: unknown, status: number): string {
  if (typeof body === "object" && body !== null && "error" in body) {
    const error = (body as { error: unknown }).error;
    if (typeof error === "object" && error !== null && "message" in error) {
      const message = (error as { message: unknown }).message;
      if (typeof message === "string") return message;
    }
  }
  return `TrustTag answered with an error (HTTP ${status}).`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
