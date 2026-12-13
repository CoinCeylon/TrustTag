/**
 * Real MidnightClient (INTERFACES §4b): the real reader plus operator writes. The wallet starts
 * when the client is created (startNow) or on the first write. Writes run one at a time, because
 * one wallet can't safely spend twice at once. Each write gets 120 s to find a ready wallet and
 * 120 s for its transaction; only registerSeller (harmless to repeat) is retried automatically.
 * Decision 004 = option C: submitReviewServerSide proves on the server; the secret is used for one
 * call and never stored or logged.
 */
import {
  TrustTagError,
  type ChainRef,
  type Hex32,
  type SubmitReviewResult,
} from "@trusttag/shared";
import {
  computeCommitment,
  computeNullifier,
  hex32ToBytes,
} from "../hashes.js";
import { assertHex32 } from "../mock/mock-reader.js";
import type { MidnightClient, ServerSubmitReviewInput } from "../types.js";
import type { ContractCalls } from "./contract-calls.js";
import type { RealMidnightReader } from "./reader.js";

/** What the real client is built from (tests pass fakes). */
export interface OperatorClientDeps {
  reader: RealMidnightReader;
  /** Connects the wallet and contract; called once, on the first write. */
  connect: () => Promise<ContractCalls>;
  /** Logs operator events. Never receives a secret. */
  logError: (message: string) => void;
  /** Start syncing the wallet now instead of on the first write (the server sets this). */
  startNow?: boolean;
  /** Time limits and retry pauses; tests shorten them. */
  timing?: Partial<OperatorTiming>;
}

/** Time limits for one write, and the pauses between registerSeller retries. */
export interface OperatorTiming {
  /** Waiting for earlier writes and for the wallet to be ready. Nothing is sent if this runs out. */
  readyTimeoutMs: number;
  /** The transaction itself (prove, balance, submit, confirm). */
  callTimeoutMs: number;
  /** Pauses before each registerSeller retry. */
  retryDelaysMs: number[];
}

const DEFAULT_TIMING: OperatorTiming = {
  readyTimeoutMs: 120_000,
  callTimeoutMs: 120_000,
  retryDelaysMs: [2_000, 5_000],
};

/** Contract assert messages (contracts/midnight/README.md → "Circuit errors"). */
const CONTRACT = {
  invalidPass: "Invalid review pass",
  alreadyUsed: "Review pass already used",
  badRating: "Rating must be between 1 and 5",
  notRegistered: "Seller is not registered",
  notOperator: "Only the operator can do this",
} as const;

const RETRY_LATER =
  "Midnight is busy or unreachable right now. Please try again in a minute.";
const NOT_READY =
  "TrustTag's Midnight wallet is still starting up. Please try again in a few minutes.";
const MAYBE_SENT =
  "Midnight is slow to confirm. It may still go through, so check before trying again.";

/** A write that ran out of time. `sent` says whether its transaction may still land. */
class WriteTimeout extends Error {
  constructor(readonly sent: boolean) {
    super(sent ? MAYBE_SENT : NOT_READY);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Rejects with `onTimeout()` if `promise` takes longer than `ms`. Doesn't stop the work itself. */
function within<T>(
  promise: Promise<T>,
  ms: number,
  onTimeout: () => Error,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(onTimeout()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function chainRef(txId: string): ChainRef {
  return { chain: "midnight", txId, explorerUrl: null, mock: false };
}

/** Maps a failed operator call to a TrustTagError the server can turn into an HTTP error. */
function operatorError(error: unknown): TrustTagError {
  if (error instanceof TrustTagError) return error;
  if (error instanceof WriteTimeout) {
    return new TrustTagError("CHAIN_UNAVAILABLE", error.message);
  }
  const text = errorText(error);
  if (text.includes(CONTRACT.notRegistered)) {
    return new TrustTagError("SELLER_NOT_FOUND", CONTRACT.notRegistered);
  }
  if (text.includes(CONTRACT.notOperator)) {
    return new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "MIDNIGHT_OPERATOR_SEED is not this contract's operator key.",
    );
  }
  return new TrustTagError("CHAIN_UNAVAILABLE", RETRY_LATER);
}

/** Maps a failed review call to a SubmitReviewResult. Never includes the secret. */
function reviewResult(error: unknown): SubmitReviewResult {
  if (error instanceof WriteTimeout) {
    return { status: "error", message: error.message };
  }
  const text = error instanceof TrustTagError ? "" : errorText(error);
  if (text.includes(CONTRACT.invalidPass)) return { status: "invalid_pass" };
  if (text.includes(CONTRACT.alreadyUsed)) return { status: "already_used" };
  if (text.includes(CONTRACT.badRating))
    return { status: "error", message: CONTRACT.badRating };
  if (text.includes(CONTRACT.notRegistered)) {
    return { status: "error", message: CONTRACT.notRegistered };
  }
  if (error instanceof TrustTagError)
    return { status: "error", message: error.message };
  return { status: "error", message: RETRY_LATER };
}

/** Creates the real operator client on top of a real reader. */
export function createRealMidnightClient(
  deps: OperatorClientDeps,
): MidnightClient {
  const timing: OperatorTiming = { ...DEFAULT_TIMING, ...deps.timing };
  let calls: Promise<ContractCalls> | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  /** The connected contract, starting the wallet if needed. A failed start is retried next time. */
  function connected(): Promise<ContractCalls> {
    calls ??= deps.connect().catch((error: unknown) => {
      calls = undefined;
      throw error;
    });
    return calls;
  }

  if (deps.startNow) {
    connected().catch(() =>
      deps.logError(
        "Midnight wallet failed to start; will retry on the next write",
      ),
    );
  }

  /**
   * Runs one write after the previous one finishes. If no ready wallet within readyTimeoutMs,
   * the write is dropped before anything is sent. The queue waits for a slow transaction even
   * after its caller timed out, so two transactions never spend at once.
   */
  function serial<T>(write: (c: ContractCalls) => Promise<T>): Promise<T> {
    let gaveUp = false;
    const ready = queue.then(async () => {
      const c = await connected();
      if (gaveUp) throw new WriteTimeout(false);
      return c;
    });
    const sent = ready.then((c) => write(c));
    queue = sent.catch(() => undefined);
    return within(ready, timing.readyTimeoutMs, () => {
      gaveUp = true;
      return new WriteTimeout(false);
    }).then(() =>
      within(sent, timing.callTimeoutMs, () => new WriteTimeout(true)),
    );
  }

  /** registerSeller is idempotent, so a failure that isn't the contract saying no is retried. */
  async function registerWithRetry(key: Uint8Array): Promise<string> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await serial((c) => c.registerSeller(key));
      } catch (error) {
        const final =
          attempt >= timing.retryDelaysMs.length ||
          errorText(error).includes(CONTRACT.notOperator) ||
          (error instanceof WriteTimeout && !error.sent);
        if (final) throw error;
        await sleep(timing.retryDelaysMs[attempt] ?? 0);
      }
    }
  }

  return {
    ...deps.reader,
    computeCommitment,
    computeNullifier,

    async registerSeller(sellerKey: Hex32) {
      const key = hex32ToBytes(sellerKey, "sellerKey");
      try {
        return chainRef(await registerWithRetry(key));
      } catch (error) {
        const mapped = operatorError(error);
        // Log the mapped message only: raw Midnight errors may echo private state.
        deps.logError(`registerSeller failed: ${mapped.message}`);
        throw mapped;
      }
    },

    async addCommitment(sellerKey: Hex32, commitment: Hex32) {
      const key = hex32ToBytes(sellerKey, "sellerKey");
      const leaf = hex32ToBytes(commitment, "commitment");
      try {
        return chainRef(await serial((c) => c.addCommitment(key, leaf)));
      } catch (error) {
        const mapped = operatorError(error);
        // Log the mapped message only: raw Midnight errors may echo private state.
        deps.logError(`addCommitment failed: ${mapped.message}`);
        throw mapped;
      }
    },

    async submitReviewServerSide(input: ServerSubmitReviewInput) {
      try {
        assertHex32({
          sellerKey: input.sellerKey,
          secret: input.secret,
          reviewHash: input.reviewHash,
        });
        if (
          !Number.isInteger(input.rating) ||
          input.rating < 1 ||
          input.rating > 5
        ) {
          return { status: "error", message: CONTRACT.badRating };
        }
        const nullifier = computeNullifier(input.secret);
        // Fast path: a used pass is rejected without proving or paying (same answer as the contract).
        if ((await deps.reader.latestLedger()).reviews.has(nullifier)) {
          return { status: "already_used" };
        }
        const txId = await serial((c) =>
          c.submitReview({
            secret: hex32ToBytes(input.secret, "secret"),
            sellerKey: hex32ToBytes(input.sellerKey, "sellerKey"),
            rating: BigInt(input.rating),
            reviewHash: hex32ToBytes(input.reviewHash, "reviewHash"),
          }),
        );
        return { status: "accepted", nullifier, midnight: chainRef(txId) };
      } catch (error) {
        const result = reviewResult(error);
        // Log only which kind of failure happened: Midnight errors may echo private inputs.
        if (result.status === "error")
          deps.logError(`submitReview failed: ${result.message}`);
        return result;
      }
    },
  };
}
