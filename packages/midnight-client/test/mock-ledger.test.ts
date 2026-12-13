import { sellerKeyFromSlug, TrustTagError } from "@trusttag/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { MockLedger } from "../src/mock/mock-ledger.js";

const SELLER = sellerKeyFromSlug("nimmis-batiks");
const C1 = "c1".repeat(32);
const N1 = "a1".repeat(32);
const N2 = "a2".repeat(32);
const HASH = "ee".repeat(32);

describe("MockLedger", () => {
  let ledger: MockLedger;
  beforeEach(() => {
    ledger = new MockLedger();
  });

  it("numbers mock transactions mock-mn-1, mock-mn-2, …", () => {
    expect(ledger.registerSeller(SELLER)).toEqual({
      chain: "midnight",
      txId: "mock-mn-1",
      explorerUrl: null,
      mock: true,
    });
    expect(ledger.addCommitment(SELLER, C1).txId).toBe("mock-mn-2");
  });

  it("registers a seller once, even if asked twice", () => {
    ledger.registerSeller(SELLER);
    ledger.addCommitment(SELLER, C1);
    ledger.registerSeller(SELLER);
    expect(ledger.getSellerState(SELLER)).toEqual({
      registered: true,
      deliveryCount: 1,
      reviewCount: 0,
      ratingSum: 0,
    });
  });

  it("refuses a commitment for an unregistered seller", () => {
    expect(() => ledger.addCommitment(SELLER, C1)).toThrow(TrustTagError);
  });

  it("checks in contract order: seller, rating, pass, nullifier", () => {
    const review = {
      sellerKey: SELLER,
      commitment: C1,
      nullifier: N1,
      rating: 5,
      reviewHash: HASH,
    };
    expect(ledger.submitReview(review)).toEqual({
      ok: false,
      reason: "sellerNotRegistered",
    });
    ledger.registerSeller(SELLER);
    expect(ledger.submitReview({ ...review, rating: 6 })).toEqual({
      ok: false,
      reason: "badRating",
    });
    expect(ledger.submitReview(review)).toEqual({
      ok: false,
      reason: "invalidPass",
    });
    ledger.addCommitment(SELLER, C1);
    expect(ledger.submitReview(review).ok).toBe(true);
    expect(ledger.submitReview(review)).toEqual({
      ok: false,
      reason: "alreadyUsed",
    });
  });

  it("keeps an append-only review log with indices 0, 1, 2", () => {
    ledger.registerSeller(SELLER);
    ledger.addCommitment(SELLER, C1);
    for (const [i, nullifier] of [N1, N2, "a3".repeat(32)].entries()) {
      ledger.submitReview({
        sellerKey: SELLER,
        commitment: C1,
        nullifier,
        rating: i + 3,
        reviewHash: HASH,
      });
    }
    expect(ledger.listReviews().map((r) => r.index)).toEqual([0, 1, 2]);
    expect(ledger.listReviews(2)).toEqual([
      {
        index: 2,
        sellerKey: SELLER,
        nullifier: "a3".repeat(32),
        reviewHash: HASH,
        rating: 5,
      },
    ]);
    expect(ledger.getSellerState(SELLER)).toMatchObject({
      reviewCount: 3,
      ratingSum: 12,
    });
    expect(() => ledger.listReviews(-1)).toThrow(TrustTagError);
  });

  it("returns copies, so callers can't change the ledger", () => {
    ledger.registerSeller(SELLER);
    ledger.getSellerState(SELLER).deliveryCount = 99;
    expect(ledger.getSellerState(SELLER).deliveryCount).toBe(0);
  });

  it("snapshot() has the GET /api/dev/midnight-ledger shape", () => {
    ledger.registerSeller(SELLER);
    ledger.addCommitment(SELLER, C1);
    ledger.submitReview({
      sellerKey: SELLER,
      commitment: C1,
      nullifier: N1,
      rating: 4,
      reviewHash: HASH,
    });
    expect(ledger.snapshot()).toEqual({
      reviews: [
        {
          index: 0,
          sellerKey: SELLER,
          nullifier: N1,
          reviewHash: HASH,
          rating: 4,
        },
      ],
      sellers: [
        {
          sellerKey: SELLER,
          state: {
            registered: true,
            deliveryCount: 1,
            reviewCount: 1,
            ratingSum: 4,
          },
        },
      ],
    });
  });
});
