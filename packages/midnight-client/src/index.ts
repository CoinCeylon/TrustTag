/**
 * @trusttag/midnight-client (server side). See docs/INTERFACES.md §4.
 * createMidnightReader: read-only, no secret. createMidnightClient: operator, P4's server only.
 * Mock when USE_MOCK_MIDNIGHT=true; both share one in-memory ledger per server process.
 */
import { TrustTagError } from "@trusttag/shared";
import { createMockMidnightClient } from "./mock/mock-client.js";
import { MockLedger } from "./mock/mock-ledger.js";
import { createMockMidnightReader } from "./mock/mock-reader.js";
import type { MidnightClient, MidnightReader } from "./types.js";

export type {
  ChainRef,
  Hex32,
  MidnightClient,
  MidnightReader,
  MidnightReviewRecord,
  MidnightSellerState,
  OnChainSellerVerificationData,
  ServerSubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
} from "./types.js";

let sharedMockLedger: MockLedger | undefined;

/** The one mock ledger of this process, created on first use. */
function mockLedger(): MockLedger {
  sharedMockLedger ??= new MockLedger();
  return sharedMockLedger;
}

function isMock(env: NodeJS.ProcessEnv): boolean {
  return env.USE_MOCK_MIDNIGHT === "true";
}

function realNotReady(): never {
  throw new TrustTagError(
    "CHAIN_UNAVAILABLE",
    "The real Midnight client is not built yet. Set USE_MOCK_MIDNIGHT=true.",
  );
}

/** Creates a read-only Midnight reader (mock or real, from USE_MOCK_MIDNIGHT). */
export function createMidnightReader(env: NodeJS.ProcessEnv): MidnightReader {
  return isMock(env) ? createMockMidnightReader(mockLedger()) : realNotReady();
}

/** Creates the operator Midnight client (mock or real, from USE_MOCK_MIDNIGHT). */
export function createMidnightClient(env: NodeJS.ProcessEnv): MidnightClient {
  return isMock(env) ? createMockMidnightClient(mockLedger()) : realNotReady();
}
