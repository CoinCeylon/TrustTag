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
import { readSellerOnChain, submitReview } from "../src/browser.js";
import { createMockMidnightClient } from "../src/mock/mock-client.js";
import {
  readSellerOnChainViaServer,
  submitReviewViaServer,
  type BrowserApiConfig,
} from "../src/mock/mock-browser.js";
import { MockLedger } from "../src/mock/mock-ledger.js";
import type { MidnightClient } from "../src/types.js";

const API = "http://test.local/api";
const SLUG = "nimmis-batiks";
const SELLER = sellerKeyFromSlug(SLUG);
const HASH5 = hashReview({
  sellerSlug: SLUG,
  rating: 5,
  text: "Lovely saree!",
});

/** A fake fetch that behaves like P4's two routes, backed by a mock client. */
function fakeServer(client: MidnightClient): typeof fetch {
  return async (url, init) => {
    const path = String(url).replace(API, "");
    if (path === "/midnight/submit-review" && init?.method === "POST") {
      const body = ServerSubmitReviewInput.safeParse(
        JSON.parse(String(init.body)),
      );
      if (!body.success) {
        return Response.json(
          { error: { code: "VALIDATION_FAILED", message: "Bad body." } },
          { status: 400 },
        );
      }
      return Response.json(await client.submitReviewServerSide(body.data));
    }
    const match = /^\/midnight\/sellers\/([0-9a-f]{64})$/.exec(path);
    if (match?.[1]) {
      return Response.json({
        state: await client.getSellerState(match[1]),
        reviewHashes: (await client.listReviews())
          .filter((r) => r.sellerKey === match[1])
          .map((r) => r.reviewHash),
        network: "mock",
        contractAddress: client.contractAddress,
      });
    }
    return Response.json(
      { error: { code: "SELLER_NOT_FOUND", message: "Not here." } },
      { status: 404 },
    );
  };
}

describe("browser functions over the server routes", () => {
  let client: MidnightClient;
  let config: BrowserApiConfig;
  let secret: string;

  beforeEach(async () => {
    client = createMockMidnightClient(new MockLedger());
    config = { apiUrl: API, fetchFn: fakeServer(client), provingDelayMs: 0 };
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
    const client = createMockMidnightClient(new MockLedger());
    const fetchFn = vi.fn(fakeServer(client));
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

  it("readSellerOnChain is not available in real mode yet", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK_MIDNIGHT", "false");
    await expect(readSellerOnChain(SELLER)).rejects.toThrow(/step 4/);
  });

  it("never pulls in the server entry or the contract runtime", () => {
    for (const file of [
      "../src/browser.ts",
      "../src/mock/mock-browser.ts",
      "../src/types.ts",
    ]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).not.toMatch(
        /midnight-contract|hashes\.js|mock-client|mock-ledger|\.\/index\.js|node:/,
      );
    }
  });
});
