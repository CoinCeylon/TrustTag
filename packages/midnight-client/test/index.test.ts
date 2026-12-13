import {
  newReviewPassSecret,
  sellerKeyFromSlug,
  TrustTagError,
} from "@trusttag/shared";
import { describe, expect, it, vi } from "vitest";
import { createMidnightClient, createMidnightReader } from "../src/index.js";
import { MockLedger } from "../src/mock/mock-ledger.js";
import { API, fakeServer } from "./fake-server.js";

const MOCK_ENV = { USE_MOCK_MIDNIGHT: "true" };

describe("createMidnightClient / createMidnightReader", () => {
  it("returns mock implementations when USE_MOCK_MIDNIGHT=true", () => {
    expect(createMidnightClient(MOCK_ENV).mode).toBe("mock");
    expect(createMidnightReader(MOCK_ENV).mode).toBe("mock");
  });

  it("shares one mock ledger across every client in the process", async () => {
    const sellerKey = sellerKeyFromSlug("shared-ledger-test");
    const client = createMidnightClient(MOCK_ENV);
    await client.registerSeller(sellerKey);
    await client.addCommitment(
      sellerKey,
      client.computeCommitment(newReviewPassSecret(), sellerKey),
    );
    const again =
      await createMidnightClient(MOCK_ENV).getSellerState(sellerKey);
    expect(again).toMatchObject({ registered: true, deliveryCount: 1 });
  });

  it("the mock reader reads GET {NEXT_PUBLIC_API_URL}/dev/midnight-ledger", async () => {
    const ledger = new MockLedger();
    const sellerKey = sellerKeyFromSlug("http-reader-test");
    ledger.registerSeller(sellerKey);
    const fetchFn = vi.fn(fakeServer(ledger));
    vi.stubGlobal("fetch", fetchFn);
    const reader = createMidnightReader({
      ...MOCK_ENV,
      NEXT_PUBLIC_API_URL: `${API}/`,
    });
    expect((await reader.getSellerState(sellerKey)).registered).toBe(true);
    expect(fetchFn).toHaveBeenCalledWith(`${API}/dev/midnight-ledger`);
    vi.unstubAllGlobals();
  });

  it("real reader: built from the Midnight env vars, with a clear error if one is missing", () => {
    const env = {
      MIDNIGHT_NETWORK: "preview",
      MIDNIGHT_INDEXER_URL: "https://indexer.test/graphql",
      MIDNIGHT_INDEXER_WS_URL: "wss://indexer.test/graphql/ws",
      MIDNIGHT_CONTRACT_ADDRESS: "ab".repeat(32),
    };
    expect(createMidnightReader(env).mode).toBe("real");
    expect(() =>
      createMidnightReader({ ...env, MIDNIGHT_INDEXER_URL: "" }),
    ).toThrow(/MIDNIGHT_INDEXER_URL is not set/);
  });

  it("real operator client fails clearly until it lands", () => {
    for (const env of [{}, { USE_MOCK_MIDNIGHT: "false" }]) {
      expect(() => createMidnightClient(env)).toThrow(TrustTagError);
      expect(() => createMidnightClient(env)).toThrow(/USE_MOCK_MIDNIGHT=true/);
    }
  });
});
