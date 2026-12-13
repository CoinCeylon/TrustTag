import {
  hashReview,
  newReviewPassSecret,
  sellerKeyFromSlug,
  SubmitReviewResult,
  TrustTagError,
} from "@trusttag/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { MockLedger } from "../src/mock/mock-ledger.js";
import { createMockMidnightClient } from "../src/mock/mock-client.js";
import { createMockMidnightReader } from "../src/mock/mock-reader.js";
import type { MidnightClient } from "../src/types.js";

const SLUG = "nimmis-batiks";
const SELLER = sellerKeyFromSlug(SLUG);
const OTHER = sellerKeyFromSlug("other-seller");
const reviewHash = (rating: number, text = "Lovely saree!") =>
  hashReview({ sellerSlug: SLUG, rating, text });

/** Registers the seller and delivers one parcel; returns the review pass secret. */
async function deliver(client: MidnightClient, sellerKey = SELLER) {
  const secret = newReviewPassSecret();
  await client.addCommitment(
    sellerKey,
    client.computeCommitment(secret, sellerKey),
  );
  return secret;
}

describe("mock MidnightClient", () => {
  let ledger: MockLedger;
  let client: MidnightClient;
  beforeEach(async () => {
    ledger = new MockLedger();
    client = createMockMidnightClient(ledger);
    await client.registerSeller(SELLER);
  });

  it("reports mock mode and returns mock ChainRefs", async () => {
    expect(client.mode).toBe("mock");
    expect(client.contractAddress).toBe("mock");
    const ref = await client.registerSeller(OTHER);
    expect(ref).toEqual({
      chain: "midnight",
      txId: "mock-mn-2",
      explorerUrl: null,
      mock: true,
    });
  });

  it("registerSeller is idempotent", async () => {
    await client.registerSeller(SELLER);
    expect(await client.getSellerState(SELLER)).toEqual({
      registered: true,
      deliveryCount: 0,
      reviewCount: 0,
      ratingSum: 0,
    });
  });

  it("addCommitment counts deliveries and needs a registered seller", async () => {
    await deliver(client);
    await deliver(client);
    expect((await client.getSellerState(SELLER)).deliveryCount).toBe(2);
    await expect(client.addCommitment(OTHER, "00".repeat(32))).rejects.toThrow(
      TrustTagError,
    );
  });

  it("getSellerState of an unknown seller is all zeros", async () => {
    expect(await client.getSellerState(OTHER)).toEqual({
      registered: false,
      deliveryCount: 0,
      reviewCount: 0,
      ratingSum: 0,
    });
  });

  it("accepted: records the review and returns its nullifier", async () => {
    const secret = await deliver(client);
    const result = await client.submitReviewServerSide({
      sellerKey: SELLER,
      secret,
      rating: 5,
      reviewHash: reviewHash(5),
    });
    expect(SubmitReviewResult.parse(result)).toEqual({
      status: "accepted",
      nullifier: client.computeNullifier(secret),
      midnight: {
        chain: "midnight",
        txId: "mock-mn-3",
        explorerUrl: null,
        mock: true,
      },
    });
    expect(await client.getSellerState(SELLER)).toMatchObject({
      reviewCount: 1,
      ratingSum: 5,
    });
  });

  it("already_used: the same pass can't review twice", async () => {
    const secret = await deliver(client);
    const input = {
      sellerKey: SELLER,
      secret,
      rating: 4,
      reviewHash: reviewHash(4),
    };
    await client.submitReviewServerSide(input);
    expect(await client.submitReviewServerSide(input)).toEqual({
      status: "already_used",
    });
    expect((await client.getSellerState(SELLER)).reviewCount).toBe(1);
  });

  it("invalid_pass: unknown secret, or a pass from another seller", async () => {
    const random = {
      sellerKey: SELLER,
      secret: newReviewPassSecret(),
      rating: 3,
      reviewHash: reviewHash(3),
    };
    expect(await client.submitReviewServerSide(random)).toEqual({
      status: "invalid_pass",
    });

    await client.registerSeller(OTHER);
    const otherSecret = await deliver(client, OTHER);
    const wrongSeller = { ...random, secret: otherSecret };
    expect(await client.submitReviewServerSide(wrongSeller)).toEqual({
      status: "invalid_pass",
    });
  });

  it("error: bad rating, unregistered seller, malformed input, without leaking the secret", async () => {
    const secret = await deliver(client);
    const base = {
      sellerKey: SELLER,
      secret,
      rating: 5,
      reviewHash: reviewHash(5),
    };
    expect(await client.submitReviewServerSide({ ...base, rating: 0 })).toEqual(
      {
        status: "error",
        message: "Rating must be between 1 and 5",
      },
    );
    expect(
      await client.submitReviewServerSide({ ...base, sellerKey: OTHER }),
    ).toEqual({
      status: "error",
      message: "Seller is not registered",
    });
    const malformed = await client.submitReviewServerSide({
      ...base,
      secret: "nope",
    });
    expect(malformed.status).toBe("error");
    expect(JSON.stringify(malformed)).not.toContain("nope");
    expect(
      JSON.stringify(
        await client.submitReviewServerSide({ ...base, rating: 9 }),
      ),
    ).not.toContain(secret);
  });

  it("isReviewRecorded needs the matching seller, nullifier and reviewHash", async () => {
    const secret = await deliver(client);
    await client.submitReviewServerSide({
      sellerKey: SELLER,
      secret,
      rating: 5,
      reviewHash: reviewHash(5),
    });
    const nullifier = client.computeNullifier(secret);
    expect(
      await client.isReviewRecorded(SELLER, nullifier, reviewHash(5)),
    ).toBe(true);
    expect(
      await client.isReviewRecorded(SELLER, nullifier, reviewHash(5, "edited")),
    ).toBe(false);
    expect(await client.isReviewRecorded(OTHER, nullifier, reviewHash(5))).toBe(
      false,
    );
    expect(
      await client.isReviewRecorded(SELLER, "00".repeat(32), reviewHash(5)),
    ).toBe(false);
  });

  it("listReviews: indices 0, 1, 2 in ledger order, with paging", async () => {
    for (const rating of [5, 3, 4]) {
      const secret = await deliver(client);
      await client.submitReviewServerSide({
        sellerKey: SELLER,
        secret,
        rating,
        reviewHash: reviewHash(rating),
      });
    }
    const all = await client.listReviews();
    expect(all.map((r) => [r.index, r.rating])).toEqual([
      [0, 5],
      [1, 3],
      [2, 4],
    ]);
    expect(await client.listReviews(1)).toEqual(all.slice(1));
    expect(await client.listReviews(3)).toEqual([]);
  });
});

describe("mock MidnightReader", () => {
  it("sees what a client on the same ledger wrote", async () => {
    const ledger = new MockLedger();
    const client = createMockMidnightClient(ledger);
    const reader = createMockMidnightReader(ledger);
    await client.registerSeller(SELLER);
    await deliver(client);
    expect(reader.mode).toBe("mock");
    expect((await reader.getSellerState(SELLER)).deliveryCount).toBe(1);
    expect("registerSeller" in reader).toBe(false);
  });

  it("rejects a malformed sellerKey", async () => {
    const reader = createMockMidnightReader(new MockLedger());
    await expect(reader.getSellerState("ABC")).rejects.toThrow(TrustTagError);
  });
});
