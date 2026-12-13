import { sellerKeyFromSlug } from "@trusttag/shared";
import { describe, expect, it } from "vitest";
import {
  createBrowserReads,
  readBrowserReaderConfig,
} from "../src/real/browser-impl.js";
import type { RealMidnightReader } from "../src/real/reader.js";
import type { MidnightReviewRecord } from "../src/types.js";

const A = sellerKeyFromSlug("nimmis-batiks");
const B = sellerKeyFromSlug("other-seller");
const CONFIG = {
  network: "preview",
  indexerUrl: "https://indexer.test/graphql",
  indexerWsUrl: "wss://indexer.test/graphql/ws",
  contractAddress: "ab".repeat(32),
};

function record(index: number, sellerKey: string): MidnightReviewRecord {
  const n = String(index).padStart(2, "0");
  return {
    index,
    sellerKey,
    nullifier: n.repeat(32),
    reviewHash: `e${index}`.repeat(32),
    rating: 4,
  };
}

function fakeReader(): RealMidnightReader {
  const log = [record(0, A), record(1, B), record(2, A)];
  return {
    mode: "real",
    contractAddress: CONFIG.contractAddress,
    latestLedger: async () => {
      throw new Error("not used");
    },
    getSellerState: async (key) => ({
      registered: key === A,
      deliveryCount: key === A ? 3 : 0,
      reviewCount: log.filter((r) => r.sellerKey === key).length,
      ratingSum: 8,
    }),
    listReviews: async () => log,
    isReviewRecorded: async () => false,
  };
}

describe("real browser reads", () => {
  it("returns only this seller's reviews, in ledger order", async () => {
    const reads = createBrowserReads(CONFIG, fakeReader());
    expect((await reads.readReviews(A)).map((r) => r.index)).toEqual([0, 2]);
    expect((await reads.readSellerState(A)).deliveryCount).toBe(3);
  });

  it("readSellerOnChain gives counters, hashes, network and address (also when destructured)", async () => {
    const { readSellerOnChain } = createBrowserReads(CONFIG, fakeReader());
    expect(await readSellerOnChain(A)).toEqual({
      state: {
        registered: true,
        deliveryCount: 3,
        reviewCount: 2,
        ratingSum: 8,
      },
      reviewHashes: ["e0".repeat(32), "e2".repeat(32)],
      network: "preview",
      contractAddress: "ab".repeat(32),
    });
  });

  it("rejects a malformed seller key", async () => {
    await expect(
      createBrowserReads(CONFIG, fakeReader()).readReviews("x"),
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
    });
  });

  it("reads its settings from the NEXT_PUBLIC_ variables, naming a missing one", () => {
    const env = {
      NEXT_PUBLIC_MIDNIGHT_NETWORK: "preview",
      NEXT_PUBLIC_MIDNIGHT_INDEXER_URL: CONFIG.indexerUrl,
      NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL: CONFIG.indexerWsUrl,
      NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS: CONFIG.contractAddress,
    };
    expect(readBrowserReaderConfig(env)).toEqual(CONFIG);
    expect(() =>
      readBrowserReaderConfig({
        ...env,
        NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL: "",
      }),
    ).toThrow(/NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL is not set/);
    expect(() =>
      readBrowserReaderConfig({
        ...env,
        NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS: "abc",
      }),
    ).toThrow(/64 lowercase hex/);
  });
});
