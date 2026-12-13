/**
 * Contract parity: P1's compiled VerifiedBuyers contract (run locally, no network, no proofs)
 * and our MockLedger go through the same scripted calls with fixed inputs. Every outcome and the
 * final ledger must match, so mock mode can't drift from the chain. Re-run when P1 changes the
 * contract (packages/midnight-client/README.md → Rules).
 */
import * as RT from "@midnight-ntwrk/compact-runtime";
import { Contract } from "@trusttag/midnight-contract";
import { sellerKeyFromSlug, type Hex32 } from "@trusttag/shared";
import { hexToBytes } from "@noble/hashes/utils";
import { describe, expect, it } from "vitest";
import { computeCommitment, computeNullifier } from "../src/hashes.js";
import { CONTRACT_ERRORS, MockLedger } from "../src/mock/mock-ledger.js";
import {
  decodeLedgerState,
  type LedgerReview,
} from "../src/real/ledger-state.js";
import {
  ZERO_KEY,
  witnesses,
  type CallerPrivateState,
} from "../src/real/witnesses.js";

type Outcome = "ok" | keyof typeof CONTRACT_ERRORS;
type Step =
  | { call: "registerSeller"; seller: Hex32 }
  | { call: "addCommitment"; seller: Hex32; secret: Hex32 }
  | { call: "submitReview"; seller: Hex32; secret: Hex32; rating: number };

const OPERATOR = "0f".repeat(32);
const SELLER = sellerKeyFromSlug("nimmis-batiks");
const UNREGISTERED = sellerKeyFromSlug("not-registered-seller");
const PASS_1 = "01".repeat(32);
const PASS_2 = "02".repeat(32);
const NEVER_DELIVERED = "03".repeat(32);

/** Review text hash: fixed per pass and rating, any 32 bytes will do. */
function reviewHashFor(secret: Hex32, rating: number): Hex32 {
  return secret.slice(0, 62) + `0${rating}`;
}

/** The script, with what both sides must answer at each step. */
const SCRIPT: [Step, Outcome][] = [
  [{ call: "registerSeller", seller: SELLER }, "ok"],
  [{ call: "registerSeller", seller: SELLER }, "ok"], // idempotent
  [
    { call: "addCommitment", seller: UNREGISTERED, secret: PASS_1 },
    "sellerNotRegistered",
  ],
  [{ call: "addCommitment", seller: SELLER, secret: PASS_1 }, "ok"],
  [{ call: "addCommitment", seller: SELLER, secret: PASS_2 }, "ok"],
  [
    { call: "submitReview", seller: SELLER, secret: PASS_1, rating: 0 },
    "badRating",
  ],
  [
    { call: "submitReview", seller: SELLER, secret: PASS_1, rating: 6 },
    "badRating",
  ],
  [
    { call: "submitReview", seller: UNREGISTERED, secret: PASS_1, rating: 5 },
    "sellerNotRegistered",
  ],
  [
    {
      call: "submitReview",
      seller: SELLER,
      secret: NEVER_DELIVERED,
      rating: 5,
    },
    "invalidPass",
  ],
  [{ call: "submitReview", seller: SELLER, secret: PASS_1, rating: 5 }, "ok"],
  [
    { call: "submitReview", seller: SELLER, secret: PASS_1, rating: 4 },
    "alreadyUsed",
  ],
  [{ call: "submitReview", seller: SELLER, secret: PASS_2, rating: 3 }, "ok"],
];

/** Turns a contract assertion failure into the matching CONTRACT_ERRORS key. */
function outcomeOf(error: unknown): Outcome {
  const message = error instanceof Error ? error.message : String(error);
  const key = (
    Object.keys(CONTRACT_ERRORS) as (keyof typeof CONTRACT_ERRORS)[]
  ).find((k) => message.includes(CONTRACT_ERRORS[k]));
  if (!key) throw error;
  return key;
}

/** P1's real contract, in memory: each call starts from the state the last one left. */
class LocalContract {
  private readonly contract = new Contract(witnesses);
  private readonly address = RT.sampleContractAddress();

  private constructor(private state: RT.ChargedState) {}

  static async deploy(): Promise<LocalContract> {
    const result = await new Contract(witnesses).initialState(
      RT.createConstructorContext(
        { operatorSecretKey: hexToBytes(OPERATOR), reviewSecret: ZERO_KEY },
        "0".repeat(64),
      ),
    );
    return new LocalContract(result.currentContractState.data);
  }

  async run(step: Step): Promise<Outcome> {
    const seller = hexToBytes(step.seller);
    try {
      const result =
        step.call === "registerSeller"
          ? await this.contract.impureCircuits.registerSeller(
              this.context("registerSeller", {}),
              seller,
            )
          : step.call === "addCommitment"
            ? await this.contract.impureCircuits.addCommitment(
                this.context("addCommitment", {}),
                seller,
                hexToBytes(computeCommitment(step.secret, step.seller)),
              )
            : await this.contract.impureCircuits.submitReview(
                this.context("submitReview", {
                  reviewSecret: hexToBytes(step.secret),
                }),
                seller,
                BigInt(step.rating),
                hexToBytes(reviewHashFor(step.secret, step.rating)),
              );
      this.state = result.context.callContext.currentQueryContext.state;
      return "ok";
    } catch (error) {
      return outcomeOf(error);
    }
  }

  /** The ledger decoded by the same code the real reader uses on indexer data. */
  decoded() {
    const contractState = new RT.ContractState();
    contractState.data = this.state;
    return decodeLedgerState(
      Buffer.from(contractState.serialize()).toString("hex"),
    );
  }

  private context(
    circuitId: "registerSeller" | "addCommitment" | "submitReview",
    secrets: Partial<CallerPrivateState>,
  ): RT.CircuitContext<CallerPrivateState> {
    return RT.createCircuitContext({
      circuitId,
      contractAddress: this.address,
      coinPublicKeyOrZswapState: "0".repeat(64),
      contractState: this.state,
      privateState: {
        operatorSecretKey: hexToBytes(OPERATOR),
        reviewSecret: secrets.reviewSecret ?? ZERO_KEY,
      },
    });
  }
}

/** The mock, driven the way the mock client drives it. */
function runOnMock(ledger: MockLedger, step: Step): Outcome {
  try {
    if (step.call === "registerSeller") ledger.registerSeller(step.seller);
    else if (step.call === "addCommitment") {
      ledger.addCommitment(
        step.seller,
        computeCommitment(step.secret, step.seller),
      );
    } else {
      const result = ledger.submitReview({
        sellerKey: step.seller,
        commitment: computeCommitment(step.secret, step.seller),
        nullifier: computeNullifier(step.secret),
        rating: step.rating,
        reviewHash: reviewHashFor(step.secret, step.rating),
      });
      return result.ok ? "ok" : result.reason;
    }
    return "ok";
  } catch (error) {
    // The mock throws SELLER_NOT_FOUND where the contract asserts.
    if (
      error instanceof Error &&
      /SELLER_NOT_FOUND|not registered/i.test(
        `${(error as { code?: string }).code} ${error.message}`,
      )
    ) {
      return "sellerNotRegistered";
    }
    throw error;
  }
}

describe("contract parity: P1's VerifiedBuyers vs MockLedger", () => {
  it("answers every scripted call the same way, and ends with the same ledger", async () => {
    const contract = await LocalContract.deploy();
    const mock = new MockLedger();

    for (const [step, expected] of SCRIPT) {
      const label = `${step.call} ${JSON.stringify(step)}`;
      expect(await contract.run(step), `contract: ${label}`).toBe(expected);
      expect(runOnMock(mock, step), `mock: ${label}`).toBe(expected);
    }

    const real = contract.decoded();
    const snapshot = mock.snapshot();
    expect(Object.fromEntries(real.sellers)).toEqual(
      Object.fromEntries(snapshot.sellers.map((s) => [s.sellerKey, s.state])),
    );
    expect(real.sellers.get(SELLER)).toEqual({
      registered: true,
      deliveryCount: 2,
      reviewCount: 2,
      ratingSum: 8,
    });

    // The contract keys reviews by the nullifier it computed in-circuit; ours must be equal.
    const mockReviews = new Map<Hex32, LedgerReview>(
      snapshot.reviews.map((r) => [
        r.nullifier,
        { sellerKey: r.sellerKey, reviewHash: r.reviewHash, rating: r.rating },
      ]),
    );
    expect(real.reviews).toEqual(mockReviews);
    expect([...real.reviews.keys()].sort()).toEqual(
      [computeNullifier(PASS_1), computeNullifier(PASS_2)].sort(),
    );
  });

  it("agrees with P1's published hash test vectors", () => {
    expect(computeCommitment("01".repeat(32), SELLER)).toBe(
      "a815a22b010c14a813ecd1b8f5a120102a6b23a9be6d66cbafd08bce1b1ed141",
    );
    expect(computeNullifier("01".repeat(32))).toBe(
      "743091d4aa9b11089fa8bb44899d4a63cbdc3a4fcf76ff209ce8942bfb3fbb80",
    );
  });
});
