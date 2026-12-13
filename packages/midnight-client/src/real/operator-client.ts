/**
 * Real MidnightClient (INTERFACES §4b): the real reader plus operator writes. The wallet starts
 * on the first write. Writes run one at a time, because one wallet can't safely spend twice at once.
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
}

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

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function chainRef(txId: string): ChainRef {
  return { chain: "midnight", txId, explorerUrl: null, mock: false };
}

/** Maps a failed operator call to a TrustTagError the server can turn into an HTTP error. */
function operatorError(error: unknown): TrustTagError {
  if (error instanceof TrustTagError) return error;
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
  let calls: Promise<ContractCalls> | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  /** Runs one write after the previous one finishes, connecting the wallet on first use. */
  function serial<T>(write: (c: ContractCalls) => Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      calls ??= deps.connect().catch((error: unknown) => {
        calls = undefined; // let the next write try again
        throw error;
      });
      return write(await calls);
    });
    queue = run.catch(() => undefined);
    return run;
  }

  return {
    ...deps.reader,
    computeCommitment,
    computeNullifier,

    async registerSeller(sellerKey: Hex32) {
      const key = hex32ToBytes(sellerKey, "sellerKey");
      try {
        return chainRef(await serial((c) => c.registerSeller(key)));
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
