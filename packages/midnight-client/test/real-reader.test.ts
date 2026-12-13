import { TrustTagError } from "@trusttag/shared";
import { describe, expect, it, vi } from "vitest";
import {
  readRealReaderConfig,
  type RealReaderConfig,
} from "../src/real/config.js";
import type { IndexerTransport } from "../src/real/indexer.js";
import type { DecodedLedger, LedgerReview } from "../src/real/ledger-state.js";
import { createRealMidnightReader } from "../src/real/reader.js";

const CONFIG: RealReaderConfig = {
  network: "preview",
  indexerUrl: "https://indexer.test/graphql",
  indexerWsUrl: "wss://indexer.test/graphql/ws",
  contractAddress: "ab".repeat(32),
};
const SELLER = "5e".repeat(32);
const N = (c: string) => c.repeat(64);
const review = (rating: number): LedgerReview => ({
  sellerKey: SELLER,
  reviewHash: N(String(rating)),
  rating,
});

/** Fake ledgers, keyed by the fake "state hex" the indexer returns. */
const STATES: Record<string, DecodedLedger> = {
  s0: ledger([]),
  // one action adds reviews "c…" and "a…" at once: ordered by nullifier inside the action
  s1: ledger([
    [N("c"), review(3)],
    [N("a"), review(5)],
  ]),
  s2: ledger([
    [N("c"), review(3)],
    [N("a"), review(5)],
    [N("b"), review(4)],
  ]),
};

function ledger(reviews: [string, LedgerReview][]): DecodedLedger {
  return {
    operatorKeyHash: "00".repeat(32),
    sellers: new Map([
      [
        SELLER,
        {
          registered: true,
          deliveryCount: 3,
          reviewCount: reviews.length,
          ratingSum: 12,
        },
      ],
    ]),
    reviews: new Map(reviews),
  };
}

/** A fake indexer: HTTP answers with `latest`, the WebSocket streams `actions`. */
function fakeIndexer(
  latest: { value: string },
  actions: { state: string; height: number }[],
) {
  const subscriptions: { height: number }[] = [];
  const fetchFn = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { query: string };
    if (body.query.includes("contract(address")) {
      return Response.json({ data: { contract: { state: latest.value } } });
    }
    return Response.json({
      data: {
        contractAction: {
          __typename: "ContractDeploy",
          transaction: { block: { height: 100 } },
        },
      },
    });
  });

  class FakeWebSocket {
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onerror: (() => void) | null = null;
    onclose: (() => void) | null = null;
    closed = false;
    constructor() {
      setTimeout(() => this.onopen?.(), 0);
    }
    send(raw: string) {
      const msg = JSON.parse(raw) as {
        type: string;
        payload?: { variables: { height: number } };
      };
      if (msg.type === "connection_init") {
        setTimeout(
          () =>
            this.onmessage?.({
              data: JSON.stringify({ type: "connection_ack" }),
            }),
          0,
        );
      } else if (msg.type === "subscribe") {
        const from = msg.payload?.variables.height ?? 0;
        subscriptions.push({ height: from });
        for (const a of actions.filter((x) => x.height >= from)) {
          setTimeout(() => {
            if (this.closed) return;
            const data = {
              contractActions: {
                __typename: "ContractCall",
                state: a.state,
                transaction: { block: { height: a.height } },
              },
            };
            this.onmessage?.({
              data: JSON.stringify({ type: "next", payload: { data } }),
            });
          }, 0);
        }
      }
    }
    close() {
      this.closed = true;
    }
  }

  const transport: IndexerTransport = {
    fetchFn: fetchFn as unknown as typeof fetch,
    webSocket: FakeWebSocket as unknown as typeof WebSocket,
    timeoutMs: 200,
    retries: 0,
  };
  return { transport, fetchFn, subscriptions };
}

const decode = (state: string) => {
  const decoded = STATES[state];
  if (!decoded) throw new Error(`unknown fake state ${state}`);
  return decoded;
};

describe("real MidnightReader", () => {
  it("numbers reviews in the order they first appeared on the ledger", async () => {
    const latest = { value: "s2" };
    const { transport } = fakeIndexer(latest, [
      { state: "s0", height: 100 },
      { state: "s1", height: 105 },
      { state: "s2", height: 110 },
    ]);
    const reader = createRealMidnightReader(CONFIG, { transport, decode });
    const log = await reader.listReviews();
    expect(log.map((r) => [r.index, r.nullifier[0], r.rating])).toEqual([
      [0, "a", 5],
      [1, "c", 3],
      [2, "b", 4],
    ]);
    expect((await reader.listReviews(2)).map((r) => r.nullifier)).toEqual([
      N("b"),
    ]);
  });

  it("reuses its cache and only streams from where it stopped", async () => {
    const latest = { value: "s1" };
    const { transport, subscriptions } = fakeIndexer(latest, [
      { state: "s1", height: 105 },
      { state: "s2", height: 110 },
    ]);
    const reader = createRealMidnightReader(CONFIG, { transport, decode });
    expect(await reader.listReviews()).toHaveLength(2);
    expect(await reader.listReviews()).toHaveLength(2);
    expect(subscriptions).toEqual([{ height: 100 }]);
    latest.value = "s2";
    expect(await reader.listReviews()).toHaveLength(3);
    expect(subscriptions).toEqual([{ height: 100 }, { height: 105 }]);
  });

  it("skips the stream entirely when there are no reviews", async () => {
    const { transport, subscriptions } = fakeIndexer({ value: "s0" }, []);
    const reader = createRealMidnightReader(CONFIG, { transport, decode });
    expect(await reader.listReviews()).toEqual([]);
    expect(subscriptions).toEqual([]);
  });

  it("reads seller counters and recorded reviews from the latest state", async () => {
    const { transport } = fakeIndexer({ value: "s2" }, []);
    const reader = createRealMidnightReader(CONFIG, { transport, decode });
    expect(reader.mode).toBe("real");
    expect(await reader.getSellerState(SELLER)).toMatchObject({
      registered: true,
      deliveryCount: 3,
    });
    expect((await reader.getSellerState("00".repeat(32))).registered).toBe(
      false,
    );
    expect(await reader.isReviewRecorded(SELLER, N("b"), N("4"))).toBe(true);
    expect(await reader.isReviewRecorded(SELLER, N("b"), N("5"))).toBe(false);
    await expect(reader.getSellerState("bad")).rejects.toThrow(TrustTagError);
  });

  it("times out with CHAIN_UNAVAILABLE if the history never catches up", async () => {
    const { transport } = fakeIndexer({ value: "s2" }, [
      { state: "s1", height: 105 },
    ]);
    const reader = createRealMidnightReader(CONFIG, { transport, decode });
    await expect(reader.listReviews()).rejects.toThrow(/timed out/);
  });

  it("turns indexer errors into CHAIN_UNAVAILABLE", async () => {
    const fetchFn = async () =>
      Response.json({ errors: [{ message: "boom" }] });
    const { transport } = fakeIndexer({ value: "s0" }, []);
    const reader = createRealMidnightReader(CONFIG, {
      transport: { ...transport, fetchFn: fetchFn as unknown as typeof fetch },
      decode,
    });
    await expect(reader.getSellerState(SELLER)).rejects.toMatchObject({
      code: "CHAIN_UNAVAILABLE",
      message: "Midnight indexer: boom",
    });
  });
});

describe("readRealReaderConfig", () => {
  const ENV = {
    MIDNIGHT_NETWORK: "preview",
    MIDNIGHT_INDEXER_URL: CONFIG.indexerUrl,
    MIDNIGHT_INDEXER_WS_URL: CONFIG.indexerWsUrl,
    MIDNIGHT_CONTRACT_ADDRESS: CONFIG.contractAddress,
  };

  it("reads the four Midnight env vars", () => {
    expect(readRealReaderConfig(ENV)).toEqual(CONFIG);
  });

  it("names the missing or malformed variable", () => {
    expect(() =>
      readRealReaderConfig({ ...ENV, MIDNIGHT_INDEXER_URL: " " }),
    ).toThrow(/MIDNIGHT_INDEXER_URL/);
    expect(() =>
      readRealReaderConfig({ ...ENV, MIDNIGHT_CONTRACT_ADDRESS: "0xabc" }),
    ).toThrow(/MIDNIGHT_CONTRACT_ADDRESS/);
  });
});
