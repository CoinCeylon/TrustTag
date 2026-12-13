/**
 * Read-only MidnightReader over the in-process mock ledger. Shares the server's ledger, so
 * a reader and a client created in the same process see the same data.
 */
import { TrustTagError, isHex32, type Hex32 } from "@trusttag/shared";
import type { MidnightReader } from "../types.js";
import type { MockLedger } from "./mock-ledger.js";

/** Contract address reported by the mock (there is no real contract). */
export const MOCK_CONTRACT_ADDRESS = "mock";

/** Throws VALIDATION_FAILED unless every value is Hex32. Never echoes the value itself. */
export function assertHex32(values: Record<string, string>): void {
  for (const [name, value] of Object.entries(values)) {
    if (!isHex32(value)) {
      throw new TrustTagError(
        "VALIDATION_FAILED",
        `${name} must be 64 lowercase hex characters.`,
      );
    }
  }
}

/** Creates a MidnightReader that reads the given mock ledger. */
export function createMockMidnightReader(ledger: MockLedger): MidnightReader {
  return {
    mode: "mock",
    contractAddress: MOCK_CONTRACT_ADDRESS,

    async getSellerState(sellerKey: Hex32) {
      assertHex32({ sellerKey });
      return ledger.getSellerState(sellerKey);
    },

    async listReviews(fromIndex = 0) {
      return ledger.listReviews(fromIndex);
    },

    async isReviewRecorded(
      sellerKey: Hex32,
      nullifier: Hex32,
      reviewHash: Hex32,
    ) {
      assertHex32({ sellerKey, nullifier, reviewHash });
      const record = ledger.findReview(nullifier);
      return (
        record?.sellerKey === sellerKey && record.reviewHash === reviewHash
      );
    },
  };
}
