import { describe, expect, it } from "vitest";
import {
  buildReviewLink,
  CreateReviewInput,
  DeliveryEvent,
  OrderEvent,
  hashOrder,
  hashReview,
  isHex32,
  MidnightLedgerSnapshot,
  newReviewPassSecret,
  OnChainSellerVerificationData,
  Review,
  parseReviewLink,
  sellerKeyFromSlug,
  toRatingX100,
  TrustTagError,
} from "../src/index.js";

// Pinned test vectors. If one of these changes, it is an INTERFACE CHANGE.
const VECTORS = {
  sellerKey: "59e97f7822c2311192603d56cd45a2a3b2e92128350906fdc1923a49b8a27e60",
  orderHash: "e77bd21f2bafe909c2ea6face6f47efe66a4ebb55e2dcecb0cba45b3dfd3449b",
  reviewHash:
    "503d593fbb07e6fb648e750cbce8a95dd7a4eb8194ad1f85da3ae39a5dd8355d",
};

describe("hash helpers", () => {
  it("sellerKeyFromSlug is stable", () => {
    expect(sellerKeyFromSlug("nimmis-batiks")).toBe(VECTORS.sellerKey);
  });

  it("hashOrder is stable", () => {
    expect(
      hashOrder("00000000-0000-4000-8000-000000000001", "nimmis-batiks"),
    ).toBe(VECTORS.orderHash);
  });

  it("hashReview is stable and trims text", () => {
    const a = hashReview({
      sellerSlug: "nimmis-batiks",
      rating: 5,
      text: "Lovely saree!",
    });
    const b = hashReview({
      sellerSlug: "nimmis-batiks",
      rating: 5,
      text: "  Lovely saree!  ",
    });
    expect(a).toBe(VECTORS.reviewHash);
    expect(b).toBe(a);
  });

  it("newReviewPassSecret gives a fresh Hex32 each time", () => {
    const a = newReviewPassSecret();
    const b = newReviewPassSecret();
    expect(isHex32(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it("toRatingX100 rounds", () => {
    expect(toRatingX100(4.666)).toBe(467);
  });
});

describe("review links", () => {
  it("round-trips and keeps the secret in the fragment", () => {
    const secret = newReviewPassSecret();
    const link = buildReviewLink(
      "http://localhost:3000/",
      "nimmis-batiks",
      secret,
    );
    expect(link).toBe(`http://localhost:3000/r/nimmis-batiks#pass=${secret}`);
    expect(parseReviewLink(link)).toEqual({
      sellerSlug: "nimmis-batiks",
      secret,
    });
  });

  it("rejects bad links", () => {
    expect(
      parseReviewLink("http://localhost:3000/r/nimmis-batiks#pass=abc"),
    ).toBeNull();
    expect(parseReviewLink("not a url")).toBeNull();
  });
});

describe("schemas and errors", () => {
  it("rejects a rating of 6", () => {
    const result = CreateReviewInput.safeParse({
      sellerSlug: "nimmis-batiks",
      rating: 6,
      text: "x",
      nullifier: "0".repeat(64),
      midnightTxId: "tx",
    });
    expect(result.success).toBe(false);
  });

  it("TrustTagError carries code and status", () => {
    const err = new TrustTagError("ORDER_NOT_FOUND", "No order with that ID.");
    expect(err.httpStatus).toBe(404);
    expect(err.toBody()).toEqual({
      error: { code: "ORDER_NOT_FOUND", message: "No order with that ID." },
    });
  });
});

describe("v1.1 additions", () => {
  const review = {
    id: "00000000-0000-4000-8000-000000000002",
    sellerSlug: "nimmis-batiks",
    rating: 5,
    text: "Lovely saree!",
    reviewHash: VECTORS.reviewHash,
    nullifier: "a".repeat(64),
    createdAt: "2026-12-13T08:30:00.000Z",
    verifiedPurchase: true,
    midnight: {
      chain: "midnight",
      txId: "mock-mn-1",
      explorerUrl: null,
      mock: true,
    },
    cardano: null,
    sellerReply: null,
  };

  it("Review requires a Hex32 nullifier", () => {
    expect(Review.safeParse(review).success).toBe(true);
    const { nullifier: _omit, ...withoutNullifier } = review;
    expect(Review.safeParse(withoutNullifier).success).toBe(false);
  });

  it("OnChainSellerVerificationData accepts state with optional extras", () => {
    const state = {
      registered: true,
      deliveryCount: 3,
      reviewCount: 1,
      ratingSum: 5,
    };
    expect(OnChainSellerVerificationData.safeParse({ state }).success).toBe(
      true,
    );
    expect(
      OnChainSellerVerificationData.safeParse({
        state,
        reviewHashes: [VECTORS.reviewHash],
        blockHeight: 517772,
        network: "preview",
      }).success,
    ).toBe(true);
  });

  it("MidnightLedgerSnapshot parses a mock ledger", () => {
    const snapshot = {
      reviews: [
        {
          index: 0,
          sellerKey: VECTORS.sellerKey,
          nullifier: "b".repeat(64),
          reviewHash: VECTORS.reviewHash,
          rating: 5,
        },
      ],
      sellers: [
        {
          sellerKey: VECTORS.sellerKey,
          state: {
            registered: true,
            deliveryCount: 1,
            reviewCount: 1,
            ratingSum: 5,
          },
        },
      ],
    };
    expect(MidnightLedgerSnapshot.safeParse(snapshot).success).toBe(true);
    const badRating = {
      ...snapshot,
      reviews: [{ ...snapshot.reviews[0], rating: 6 }],
    };
    expect(MidnightLedgerSnapshot.safeParse(badRating).success).toBe(false);
  });
});

describe("v1.2 webhook schemas", () => {
  const order = {
    sellerSlug: "nimmis-batiks",
    item: "Batik saree",
    priceLkr: 6500,
    buyerPhone: "0771234567",
    deliveryAddress: "12 Temple Road, Kandy",
  };

  it("OrderEvent is CreateOrderInput plus the shop's order number", () => {
    expect(
      OrderEvent.safeParse({ ...order, externalOrderId: "SHOP-1001" }).success,
    ).toBe(true);
    expect(OrderEvent.safeParse(order).success).toBe(false);
    expect(
      OrderEvent.safeParse({ ...order, externalOrderId: "x".repeat(65) })
        .success,
    ).toBe(false);
  });

  it("DeliveryEvent needs a known courier; deliveredAt is optional ISO", () => {
    const event = {
      sellerSlug: "nimmis-batiks",
      externalOrderId: "SHOP-1001",
      courierId: "mock-courier-1",
    };
    expect(DeliveryEvent.safeParse(event).success).toBe(true);
    expect(
      DeliveryEvent.safeParse({
        ...event,
        deliveredAt: "2026-12-13T08:30:00.000Z",
      }).success,
    ).toBe(true);
    expect(
      DeliveryEvent.safeParse({ ...event, deliveredAt: "yesterday" }).success,
    ).toBe(false);
    expect(
      DeliveryEvent.safeParse({ ...event, courierId: "fake" }).success,
    ).toBe(false);
  });
});
