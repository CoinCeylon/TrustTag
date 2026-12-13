/**
 * @trusttag/midnight-client (server side). See docs/INTERFACES.md §4.
 * createMidnightReader: read-only, no secret. createMidnightClient: operator, P4's server only.
 * Mock when USE_MOCK_MIDNIGHT=true: the client owns one in-memory ledger per server process;
 * the reader reads it over GET {NEXT_PUBLIC_API_URL}/dev/midnight-ledger (INTERFACES §4a).
 */
import { TrustTagError } from "@trusttag/shared";
import { createMockMidnightClient } from "./mock/mock-client.js";
import { MockLedger } from "./mock/mock-ledger.js";
import { createHttpMockMidnightReader } from "./mock/mock-reader.js";
import { readRealReaderConfig } from "./real/config.js";
import { createRealMidnightReader } from "./real/reader.js";
import type { MidnightClient, MidnightReader } from "./types.js";

export type {
  ChainRef,
  Hex32,
  MidnightClient,
  MidnightLedgerSnapshot,
  MidnightReader,
  MidnightReviewRecord,
  MidnightSellerState,
  OnChainSellerVerificationData,
  ServerSubmitReviewInput,
  SubmitReviewResult,
  SubmitStage,
} from "./types.js";

const DEFAULT_API_URL = "http://localhost:4000/api";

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
    "The real Midnight operator client is not built yet. Set USE_MOCK_MIDNIGHT=true.",
  );
}

/** Creates a read-only Midnight reader (mock or real, from USE_MOCK_MIDNIGHT). */
export function createMidnightReader(env: NodeJS.ProcessEnv): MidnightReader {
  if (!isMock(env)) return createRealMidnightReader(readRealReaderConfig(env));
  const apiUrl = (env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL).replace(
    /\/+$/,
    "",
  );
  return createHttpMockMidnightReader({
    apiUrl,
    fetchFn: (...args) => fetch(...args),
  });
}

/** Creates the operator Midnight client (mock or real, from USE_MOCK_MIDNIGHT). */
export function createMidnightClient(env: NodeJS.ProcessEnv): MidnightClient {
  return isMock(env) ? createMockMidnightClient(mockLedger()) : realNotReady();
}
