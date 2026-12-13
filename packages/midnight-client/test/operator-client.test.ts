import {
  newReviewPassSecret,
  sellerKeyFromSlug,
  TrustTagError,
} from "@trusttag/shared";
import { describe, expect, it, vi } from "vitest";
import { computeNullifier } from "../src/hashes.js";
import type { ContractCalls } from "../src/real/contract-calls.js";
import type { DecodedLedger } from "../src/real/ledger-state.js";
import { createRealMidnightClient } from "../src/real/operator-client.js";
import type { RealMidnightReader } from "../src/real/reader.js";

const SELLER = sellerKeyFromSlug("nimmis-batiks");
const HASH = "ee".repeat(32);

function fakeReader(usedNullifiers: string[] = []): RealMidnightReader {
  const ledger: DecodedLedger = {
    operatorKeyHash: "00".repeat(32),
    sellers: new Map(),
    reviews: new Map(
      usedNullifiers.map((n) => [
        n,
        { sellerKey: SELLER, reviewHash: HASH, rating: 5 },
      ]),
    ),
  };
  return {
    mode: "real",
    contractAddress: "ab".repeat(32),
    latestLedger: async () => ledger,
    getSellerState: async () => ({
      registered: true,
      deliveryCount: 0,
      reviewCount: 0,
      ratingSum: 0,
    }),
    listReviews: async () => [],
    isReviewRecorded: async () => false,
  };
}

function fakeCalls(overrides: Partial<ContractCalls> = {}): ContractCalls {
  return {
    registerSeller: vi.fn(async () => "tx-register"),
    addCommitment: vi.fn(async () => "tx-commit"),
    submitReview: vi.fn(async () => "tx-review"),
    ...overrides,
  };
}

function setup(calls: ContractCalls, reader = fakeReader()) {
  const logs: string[] = [];
  const connect = vi.fn(async () => calls);
  const client = createRealMidnightClient({
    reader,
    connect,
    logError: (m) => logs.push(m),
  });
  return { client, connect, logs };
}

describe("real MidnightClient: operator writes", () => {
  it("returns real ChainRefs and connects the wallet once, lazily", async () => {
    const { client, connect } = setup(fakeCalls());
    expect(connect).not.toHaveBeenCalled();
    expect(await client.registerSeller(SELLER)).toEqual({
      chain: "midnight",
      txId: "tx-register",
      explorerUrl: null,
      mock: false,
    });
    expect((await client.addCommitment(SELLER, "c1".repeat(32))).txId).toBe(
      "tx-commit",
    );
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("runs writes one at a time", async () => {
    const order: string[] = [];
    const slow = (name: string) => async () => {
      order.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, 10));
      order.push(`end ${name}`);
      return name;
    };
    const { client } = setup(
      fakeCalls({ registerSeller: slow("a"), addCommitment: slow("b") }),
    );
    await Promise.all([
      client.registerSeller(SELLER),
      client.addCommitment(SELLER, "c1".repeat(32)),
    ]);
    expect(order).toEqual(["start a", "end a", "start b", "end b"]);
  });

  it("maps contract errors to TrustTagErrors and retries a failed connection", async () => {
    const calls = fakeCalls({
      addCommitment: async () => {
        throw new Error("failed assert: Seller is not registered");
      },
      registerSeller: async () => {
        throw new Error("failed assert: Only the operator can do this");
      },
    });
    const { client, logs } = setup(calls);
    await expect(
      client.addCommitment(SELLER, "c1".repeat(32)),
    ).rejects.toMatchObject({ code: "SELLER_NOT_FOUND" });
    await expect(client.registerSeller(SELLER)).rejects.toThrow(
      /not this contract's operator key/,
    );
    expect(logs).toHaveLength(2);

    const connect = vi
      .fn<() => Promise<ContractCalls>>()
      .mockRejectedValueOnce(new Error("wallet sync failed"))
      .mockResolvedValue(fakeCalls());
    const flaky = createRealMidnightClient({
      reader: fakeReader(),
      connect,
      logError: () => undefined,
    });
    await expect(
      flaky.addCommitment(SELLER, "c1".repeat(32)),
    ).rejects.toMatchObject({
      code: "CHAIN_UNAVAILABLE",
    });
    expect((await flaky.addCommitment(SELLER, "c1".repeat(32))).txId).toBe(
      "tx-commit",
    );
  });

  it("rejects malformed keys before touching the chain", async () => {
    const { client, connect } = setup(fakeCalls());
    await expect(client.registerSeller("nope")).rejects.toThrow(TrustTagError);
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("real MidnightClient: submitReviewServerSide (Decision 004 = C)", () => {
  it("accepted: proves with the secret's bytes and a bigint rating", async () => {
    const calls = fakeCalls();
    const { client } = setup(calls);
    const secret = newReviewPassSecret();
    expect(
      await client.submitReviewServerSide({
        sellerKey: SELLER,
        secret,
        rating: 4,
        reviewHash: HASH,
      }),
    ).toEqual({
      status: "accepted",
      nullifier: computeNullifier(secret),
      midnight: {
        chain: "midnight",
        txId: "tx-review",
        explorerUrl: null,
        mock: false,
      },
    });
    expect(calls.submitReview).toHaveBeenCalledWith(
      expect.objectContaining({ rating: 4n }),
    );
  });

  it("already_used: answered from the ledger without proving", async () => {
    const secret = newReviewPassSecret();
    const calls = fakeCalls();
    const { client, connect } = setup(
      calls,
      fakeReader([computeNullifier(secret)]),
    );
    expect(
      await client.submitReviewServerSide({
        sellerKey: SELLER,
        secret,
        rating: 5,
        reviewHash: HASH,
      }),
    ).toEqual({ status: "already_used" });
    expect(connect).not.toHaveBeenCalled();
  });

  it("maps every contract rejection and never leaks the secret", async () => {
    const secret = newReviewPassSecret();
    const input = { sellerKey: SELLER, secret, rating: 5, reviewHash: HASH };
    const failWith = (message: string) =>
      setup(
        fakeCalls({
          submitReview: async () => {
            throw new Error(`${message} (witness ${secret})`);
          },
        }),
      );
    const cases: [string, unknown][] = [
      ["failed assert: Invalid review pass", { status: "invalid_pass" }],
      ["failed assert: Review pass already used", { status: "already_used" }],
      [
        "failed assert: Seller is not registered",
        { status: "error", message: "Seller is not registered" },
      ],
      [
        "socket hang up",
        { status: "error", message: expect.stringContaining("try again") },
      ],
    ];
    for (const [message, expected] of cases) {
      const { client, logs } = failWith(message);
      const result = await client.submitReviewServerSide(input);
      expect(result).toEqual(expected);
      expect(JSON.stringify(result) + logs.join()).not.toContain(secret);
    }
  });

  it("returns error results for bad input without connecting", async () => {
    const { client, connect } = setup(fakeCalls());
    const base = {
      sellerKey: SELLER,
      secret: newReviewPassSecret(),
      rating: 5,
      reviewHash: HASH,
    };
    expect(await client.submitReviewServerSide({ ...base, rating: 0 })).toEqual(
      {
        status: "error",
        message: "Rating must be between 1 and 5",
      },
    );
    const malformed = await client.submitReviewServerSide({
      ...base,
      secret: "secret-value",
    });
    expect(malformed.status).toBe("error");
    expect(JSON.stringify(malformed)).not.toContain("secret-value");
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("real MidnightClient: time limits, retries, early start", () => {
  const FAST = { readyTimeoutMs: 50, callTimeoutMs: 50, retryDelaysMs: [1, 1] };
  const never = () => new Promise<never>(() => undefined);

  it("starts the wallet straight away when startNow is set", async () => {
    const connect = vi.fn(async () => fakeCalls());
    createRealMidnightClient({
      reader: fakeReader(),
      connect,
      logError: () => undefined,
      startNow: true,
    });
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("gives up before sending anything if the wallet isn't ready in time", async () => {
    const calls = fakeCalls();
    let finishStart: (c: ContractCalls) => void = () => undefined;
    const connect = () => new Promise<ContractCalls>((r) => (finishStart = r));
    const client = createRealMidnightClient({
      reader: fakeReader(),
      connect,
      logError: () => undefined,
      timing: FAST,
    });
    await expect(client.addCommitment(SELLER, "c1".repeat(32))).rejects.toThrow(
      /still starting up/,
    );
    finishStart(calls);
    await new Promise((r) => setTimeout(r, 10));
    expect(calls.addCommitment).not.toHaveBeenCalled(); // the dropped write never runs later
    expect((await client.addCommitment(SELLER, "c1".repeat(32))).txId).toBe(
      "tx-commit",
    );
  });

  it("says a slow transaction may still land, and keeps later writes waiting for it", async () => {
    let finish: (id: string) => void = () => undefined;
    const order: string[] = [];
    const calls = fakeCalls({
      addCommitment: () => new Promise<string>((r) => (finish = r)),
      registerSeller: async () => {
        order.push("register");
        return "tx-register";
      },
    });
    const client = createRealMidnightClient({
      reader: fakeReader(),
      connect: async () => calls,
      logError: () => undefined,
      timing: { ...FAST, readyTimeoutMs: 5_000 },
    });
    await expect(client.addCommitment(SELLER, "c1".repeat(32))).rejects.toThrow(
      /may still go through/,
    );
    const next = client.registerSeller(SELLER);
    await new Promise((r) => setTimeout(r, 20));
    expect(order).toEqual([]); // still waiting for the slow transaction
    finish("tx-late");
    expect((await next).txId).toBe("tx-register");

    const slowReview = createRealMidnightClient({
      reader: fakeReader(),
      connect: async () => fakeCalls({ submitReview: never }),
      logError: () => undefined,
      timing: FAST,
    });
    const result = await slowReview.submitReviewServerSide({
      sellerKey: SELLER,
      secret: newReviewPassSecret(),
      rating: 5,
      reviewHash: HASH,
    });
    expect(result).toEqual({
      status: "error",
      message: expect.stringMatching(/may still go through/),
    });
  });

  it("retries registerSeller (harmless to repeat) but not other writes or an operator refusal", async () => {
    const register = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockRejectedValueOnce(new Error("socket hang up"))
      .mockResolvedValue("tx-register");
    const addCommitment = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new Error("socket hang up"));
    const client = createRealMidnightClient({
      reader: fakeReader(),
      connect: async () =>
        fakeCalls({ registerSeller: register, addCommitment }),
      logError: () => undefined,
      timing: FAST,
    });
    expect((await client.registerSeller(SELLER)).txId).toBe("tx-register");
    expect(register).toHaveBeenCalledTimes(3);
    await expect(client.addCommitment(SELLER, "c1".repeat(32))).rejects.toThrow(
      /try again/,
    );
    expect(addCommitment).toHaveBeenCalledTimes(1);

    const refused = vi
      .fn<() => Promise<string>>()
      .mockRejectedValue(new Error("Only the operator can do this"));
    const notOperator = createRealMidnightClient({
      reader: fakeReader(),
      connect: async () => fakeCalls({ registerSeller: refused }),
      logError: () => undefined,
      timing: FAST,
    });
    await expect(notOperator.registerSeller(SELLER)).rejects.toThrow(
      /operator key/,
    );
    expect(refused).toHaveBeenCalledTimes(1);
  });
});
