import { hashReview, sellerKeyFromSlug, TrustTagError } from "@trusttag/shared";
import { describe, expect, it } from "vitest";
import { MockLedger } from "../src/mock/mock-ledger.js";
import { createHttpMockMidnightReader } from "../src/mock/mock-reader.js";
import { API, fakeServer } from "./fake-server.js";

const SELLER = sellerKeyFromSlug("nimmis-batiks");
const OTHER = sellerKeyFromSlug("other-seller");
const C1 = "c1".repeat(32);
const hash = (rating: number) =>
  hashReview({ sellerSlug: "nimmis-batiks", rating, text: "Nice" });

/** A ledger with three reviews: two for SELLER, one for OTHER. */
function seededLedger(): MockLedger {
  const ledger = new MockLedger();
  for (const key of [SELLER, OTHER]) {
    ledger.registerSeller(key);
    ledger.addCommitment(key, C1);
  }
  const reviews = [
    [SELLER, "a1", 5],
    [OTHER, "a2", 2],
    [SELLER, "a3", 4],
  ] as const;
  for (const [sellerKey, n, rating] of reviews) {
    ledger.submitReview({
      sellerKey,
      commitment: C1,
      nullifier: n.repeat(32),
      rating,
      reviewHash: hash(rating),
    });
  }
  return ledger;
}

describe("HTTP mock MidnightReader (GET /api/dev/midnight-ledger)", () => {
  const reader = createHttpMockMidnightReader({
    apiUrl: API,
    fetchFn: fakeServer(seededLedger()),
  });

  it("lists all reviews in ledger order, with paging", async () => {
    expect((await reader.listReviews()).map((r) => r.index)).toEqual([0, 1, 2]);
    expect((await reader.listReviews(2)).map((r) => r.nullifier)).toEqual([
      "a3".repeat(32),
    ]);
    await expect(reader.listReviews(-1)).rejects.toThrow(TrustTagError);
  });

  it("reads seller counters and checks recorded reviews", async () => {
    expect(reader.mode).toBe("mock");
    expect(await reader.getSellerState(SELLER)).toEqual({
      registered: true,
      deliveryCount: 1,
      reviewCount: 2,
      ratingSum: 9,
    });
    expect(
      await reader.isReviewRecorded(SELLER, "a1".repeat(32), hash(5)),
    ).toBe(true);
    expect(await reader.isReviewRecorded(OTHER, "a1".repeat(32), hash(5))).toBe(
      false,
    );
    expect(
      await reader.isReviewRecorded(SELLER, "a1".repeat(32), hash(4)),
    ).toBe(false);
  });
});
