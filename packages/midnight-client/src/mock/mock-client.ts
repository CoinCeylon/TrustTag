/**
 * MidnightClient on the in-process mock ledger. Uses the contract's real hash circuits, so
 * commitments made in mock mode are the same as in real mode.
 */
import type { SubmitReviewResult } from "@trusttag/shared";
import { computeCommitment, computeNullifier } from "../hashes.js";
import type { MidnightClient, ServerSubmitReviewInput } from "../types.js";
import { CONTRACT_ERRORS, type MockLedger } from "./mock-ledger.js";
import { assertHex32, createMockMidnightReader } from "./mock-reader.js";

/** Creates a mock MidnightClient that reads and writes the given mock ledger. */
export function createMockMidnightClient(ledger: MockLedger): MidnightClient {
  return {
    ...createMockMidnightReader(ledger),
    computeCommitment,
    computeNullifier,

    async registerSeller(sellerKey) {
      assertHex32({ sellerKey });
      return ledger.registerSeller(sellerKey);
    },

    async addCommitment(sellerKey, commitment) {
      assertHex32({ sellerKey, commitment });
      return ledger.addCommitment(sellerKey, commitment);
    },

    async submitReviewServerSide(input) {
      return submitOnLedger(ledger, input);
    },
  };
}

/** Runs one review on the mock ledger and maps the outcome to a SubmitReviewResult. Never throws. */
function submitOnLedger(
  ledger: MockLedger,
  input: ServerSubmitReviewInput,
): SubmitReviewResult {
  try {
    assertHex32({
      sellerKey: input.sellerKey,
      secret: input.secret,
      reviewHash: input.reviewHash,
    });
    const nullifier = computeNullifier(input.secret);
    const outcome = ledger.submitReview({
      sellerKey: input.sellerKey,
      commitment: computeCommitment(input.secret, input.sellerKey),
      nullifier,
      rating: input.rating,
      reviewHash: input.reviewHash,
    });
    if (outcome.ok)
      return { status: "accepted", nullifier, midnight: outcome.ref };
    if (outcome.reason === "invalidPass") return { status: "invalid_pass" };
    if (outcome.reason === "alreadyUsed") return { status: "already_used" };
    return { status: "error", message: CONTRACT_ERRORS[outcome.reason] };
  } catch (error) {
    // Messages from assertHex32 name the field, never its value, so the secret can't leak.
    const message =
      error instanceof Error ? error.message : "Unexpected error.";
    return { status: "error", message };
  }
}
