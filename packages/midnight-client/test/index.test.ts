import {
  newReviewPassSecret,
  sellerKeyFromSlug,
  TrustTagError,
} from "@trusttag/shared";
import { describe, expect, it } from "vitest";
import { createMidnightClient, createMidnightReader } from "../src/index.js";

const MOCK_ENV = { USE_MOCK_MIDNIGHT: "true" };

describe("createMidnightClient / createMidnightReader", () => {
  it("returns mock implementations when USE_MOCK_MIDNIGHT=true", () => {
    expect(createMidnightClient(MOCK_ENV).mode).toBe("mock");
    expect(createMidnightReader(MOCK_ENV).mode).toBe("mock");
  });

  it("shares one mock ledger across every client and reader in the process", async () => {
    const sellerKey = sellerKeyFromSlug("shared-ledger-test");
    const client = createMidnightClient(MOCK_ENV);
    await client.registerSeller(sellerKey);
    await client.addCommitment(
      sellerKey,
      client.computeCommitment(newReviewPassSecret(), sellerKey),
    );
    expect(
      (await createMidnightReader(MOCK_ENV).getSellerState(sellerKey))
        .deliveryCount,
    ).toBe(1);
    expect(
      (await createMidnightClient(MOCK_ENV).getSellerState(sellerKey))
        .registered,
    ).toBe(true);
  });

  it("fails clearly in real mode until step 3 lands", () => {
    for (const env of [{}, { USE_MOCK_MIDNIGHT: "false" }]) {
      expect(() => createMidnightClient(env)).toThrow(TrustTagError);
      expect(() => createMidnightReader(env)).toThrow(/USE_MOCK_MIDNIGHT=true/);
    }
  });
});
