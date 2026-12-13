import { readFileSync } from "node:fs";
import {
  hashReview,
  newReviewPassSecret,
  sellerKeyFromSlug,
  ServerSubmitReviewInput,
  TrustTagError,
  type SubmitStage,
} from "@trusttag/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readReviews,
  readSellerOnChain,
  readSellerState,
  submitReview,
} from "../src/browser.js";
import { createMockMidnightClient } from "../src/mock/mock-client.js";
import {
  readReviewsViaServer,
  readSellerOnChainViaServer,
  readSellerStateViaServer,
  submitReviewViaServer,
  type BrowserApiConfig,
} from "../src/mock/mock-browser.js";
import { MockLedger } from "../src/mock/mock-ledger.js";
import { API, fakeServer } from "./fake-server.js";
import type { MidnightClient } from "../src/types.js";

const SLUG = "nimmis-batiks";
const SELLER = sellerKeyFromSlug(SLUG);
const HASH5 = hashReview({
  sellerSlug: SLUG,
  rating: 5,
  text: "Lovely saree!",
});

describe("browser functions over the server routes", () => {
  let client: MidnightClient;
  let config: BrowserApiConfig;
  let secret: string;

  beforeEach(async () => {
    const ledger = new MockLedger();
    client = createMockMidnightClient(ledger);
    config = { apiUrl: API, fetchFn: fakeServer(ledger), provingDelayMs: 0 };
    await client.registerSeller(SELLER);
    secret = newReviewPassSecret();
    await client.addCommitment(
      SELLER,
      client.computeCommitment(secret, SELLER),
    );
  });

  it("reports the four stages in order and is accepted", async () => {
    const stages: SubmitStage[] = [];
    const result = await submitReviewViaServer(
      { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 },
      (s) => stages.push(s),
      config,
    );
    expect(stages).toEqual([
      "preparing",
      "proving",
      "submitting",
      "confirming",
    ]);
    expect(result).toMatchObject({
      status: "accepted",
      midnight: { mock: true },
    });
  });

  it("real mode: stays on 'proving' while the server proves, then 'submitting', in order", async () => {
    vi.useFakeTimers();
    try {
      const stages: SubmitStage[] = [];
      let answer: (r: Response) => void = () => undefined;
      const slowServer = (() =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        })) as typeof fetch;
      const pending = submitReviewViaServer(
        { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 },
        (s) => stages.push(s),
        { ...config, fetchFn: slowServer, serverProvingEstimateMs: 15_000 },
      );
      await vi.advanceTimersByTimeAsync(14_000);
      expect(stages).toEqual(["preparing", "proving"]);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(stages).toEqual(["preparing", "proving", "submitting"]);
      answer(
        new Response(JSON.stringify({ status: "invalid_pass" }), {
          status: 200,
        }),
      );
      expect(await pending).toEqual({ status: "invalid_pass" });
      expect(stages).toEqual([
        "preparing",
        "proving",
        "submitting",
        "confirming",
      ]);

      // A fast answer still shows every stage once, in order.
      const quick: SubmitStage[] = [];
      await submitReviewViaServer(
        { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 },
        (s) => quick.push(s),
        { ...config, serverProvingEstimateMs: 15_000 },
      );
      await vi.advanceTimersByTimeAsync(20_000);
      expect(quick).toEqual([
        "preparing",
        "proving",
        "submitting",
        "confirming",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("returns already_used on the second try and invalid_pass for an unknown pass", async () => {
    const input = { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 };
    await submitReviewViaServer(input, undefined, config);
    expect(await submitReviewViaServer(input, undefined, config)).toEqual({
      status: "already_used",
    });
    expect(
      await submitReviewViaServer(
        { ...input, secret: newReviewPassSecret() },
        undefined,
        config,
      ),
    ).toEqual({ status: "invalid_pass" });
  });

  it("returns friendly errors without calling the server for bad input", async () => {
    const fetchFn = vi.fn(config.fetchFn);
    const result = await submitReviewViaServer(
      { sellerKey: SELLER, secret: "broken", rating: 5, reviewHash: HASH5 },
      undefined,
      { ...config, fetchFn },
    );
    expect(result).toEqual({
      status: "error",
      message: "This review link is damaged or incomplete.",
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("turns network failures, error bodies and odd answers into error results", async () => {
    const input = { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 };
    const offline: typeof fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(
      await submitReviewViaServer(input, undefined, {
        ...config,
        fetchFn: offline,
      }),
    ).toEqual({
      status: "error",
      message: "Could not reach TrustTag. Check your connection and try again.",
    });
    const failing: typeof fetch = async () =>
      Response.json(
        { error: { code: "INTERNAL", message: "Server down." } },
        { status: 500 },
      );
    expect(
      await submitReviewViaServer(input, undefined, {
        ...config,
        fetchFn: failing,
      }),
    ).toEqual({
      status: "error",
      message: "Server down.",
    });
    const odd: typeof fetch = async () => Response.json({ status: "maybe" });
    expect(
      (
        await submitReviewViaServer(input, undefined, {
          ...config,
          fetchFn: odd,
        })
      ).status,
    ).toBe("error");
  });

  it("readSellerState / readReviews read the design route GET /dev/midnight-ledger", async () => {
    const fetchFn = vi.fn(config.fetchFn);
    const cfg = { ...config, fetchFn };
    await submitReviewViaServer(
      { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 },
      undefined,
      cfg,
    );
    expect(await readSellerStateViaServer(SELLER, cfg)).toEqual({
      registered: true,
      deliveryCount: 1,
      reviewCount: 1,
      ratingSum: 5,
    });
    expect(await readReviewsViaServer(SELLER, cfg)).toEqual([
      {
        index: 0,
        sellerKey: SELLER,
        nullifier: client.computeNullifier(secret),
        reviewHash: HASH5,
        rating: 5,
      },
    ]);
    expect(
      await readReviewsViaServer(sellerKeyFromSlug("nobody"), cfg),
    ).toEqual([]);
    expect(fetchFn).toHaveBeenLastCalledWith(`${API}/dev/midnight-ledger`);
  });

  it("reads fail with CHAIN_UNAVAILABLE when the route is missing or odd", async () => {
    const notFound: typeof fetch = async () =>
      Response.json(
        { error: { code: "INTERNAL", message: "Not mock mode." } },
        { status: 404 },
      );
    await expect(
      readSellerStateViaServer(SELLER, { ...config, fetchFn: notFound }),
    ).rejects.toThrow("Not mock mode.");
    const odd: typeof fetch = async () => Response.json({ reviews: "?" });
    await expect(
      readReviewsViaServer(SELLER, { ...config, fetchFn: odd }),
    ).rejects.toThrow(TrustTagError);
  });

  it("readSellerOnChainViaServer returns counters and review hashes", async () => {
    await submitReviewViaServer(
      { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH5 },
      undefined,
      config,
    );
    expect(await readSellerOnChainViaServer(SELLER, config)).toEqual({
      state: {
        registered: true,
        deliveryCount: 1,
        reviewCount: 1,
        ratingSum: 5,
      },
      reviewHashes: [HASH5],
      network: "mock",
      contractAddress: "mock",
    });
    await expect(readSellerOnChainViaServer("nope", config)).rejects.toThrow(
      TrustTagError,
    );
  });
});

describe("@trusttag/midnight-client/browser entry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("in mock mode waits ~1.5 s in 'proving' and calls NEXT_PUBLIC_API_URL", async () => {
    vi.useFakeTimers();
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_MIDNIGHT", "true");
    vi.stubEnv("NEXT_PUBLIC_API_URL", `${API}/`);
    const fetchFn = vi.fn(fakeServer(new MockLedger()));
    vi.stubGlobal("fetch", fetchFn);

    const stages: SubmitStage[] = [];
    const pending = submitReview(
      {
        sellerKey: SELLER,
        secret: newReviewPassSecret(),
        rating: 5,
        reviewHash: HASH5,
      },
      (s) => stages.push(s),
    );
    await vi.advanceTimersByTimeAsync(1400);
    expect(stages).toEqual(["preparing", "proving"]);
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toEqual({
      status: "error",
      message: "Seller is not registered",
    });
    expect(fetchFn).toHaveBeenCalledWith(
      `${API}/midnight/submit-review`,
      expect.anything(),
    );
  });

  it("browser reads use the mock ledger route in mock mode", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_MIDNIGHT", "true");
    vi.stubEnv("NEXT_PUBLIC_API_URL", API);
    const ledger = new MockLedger();
    ledger.registerSeller(SELLER);
    vi.stubGlobal("fetch", fakeServer(ledger));
    expect((await readSellerState(SELLER)).registered).toBe(true);
    expect(await readReviews(SELLER)).toEqual([]);
    expect((await readSellerOnChain(SELLER)).reviewHashes).toEqual([]);
  });

  it("real mode reads the indexer and names a missing NEXT_PUBLIC_ setting", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_MIDNIGHT", "false");
    vi.stubEnv("NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS", "");
    await expect(readSellerOnChain(SELLER)).rejects.toThrow(
      /NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS is not set/,
    );
    // A failed start is not cached: the next call tries again.
    await expect(readReviews(SELLER)).rejects.toThrow(/is not set/);
  });

  it("never pulls in the server entry or the contract runtime", () => {
    for (const file of [
      "../src/browser.ts",
      "../src/mock/mock-browser.ts",
      "../src/mock/ledger-snapshot.ts",
      "../src/types.ts",
    ]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).not.toMatch(
        /midnight-contract|hashes\.js|mock-client|mock-ledger|\.\/index\.js|node:/,
      );
    }
    // Real reads load lazily, and never the wallet, providers or Node-only modules.
    const browser = readFileSync(
      new URL("../src/browser.ts", import.meta.url),
      "utf8",
    );
    expect(browser).not.toMatch(/^import \{[^}]*\} from "\.\/real\//m);
    for (const file of [
      "browser-impl",
      "reader",
      "indexer",
      "config",
      "ledger-state",
    ]) {
      const source = readFileSync(
        new URL(`../src/real/${file}.ts`, import.meta.url),
        "utf8",
      );
      expect(source).not.toMatch(
        /providers|contract-calls|wallet|testkit|node:|from "ws"/,
      );
    }
  });
});
