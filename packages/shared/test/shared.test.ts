import { describe, expect, it } from "vitest";
import {
  buildReviewLink,
  CreateReviewInput,
  hashOrder,
  hashReview,
  isHex32,
  newReviewPassSecret,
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
