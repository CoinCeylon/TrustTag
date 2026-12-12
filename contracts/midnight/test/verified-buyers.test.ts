import { describe, expect, it } from "vitest";
import { pureCircuits } from "../managed/contract/index.js";
import { witnesses } from "../src/witnesses.js";
import {
  VerifiedBuyersSimulator,
  bytesToHex,
  filledKey,
  hexToBytes,
} from "./simulator.js";

const OPERATOR_KEY = filledKey(1);
const STRANGER_KEY = filledKey(2);
// sellerKeyFromSlug("nimmis-batiks"), the test vector in docs/INTERFACES.md §3.
const NIMMI = hexToBytes(
  "59e97f7822c2311192603d56cd45a2a3b2e92128350906fdc1923a49b8a27e60",
);
const OTHER_SELLER = filledKey(9);

describe("VerifiedBuyers deploy", () => {
  it("stores only a hash of the operator key, not the key itself", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    const hash = sim.ledger().operatorKeyHash;
    expect(hash).toHaveLength(32);
    expect(hash).not.toEqual(OPERATOR_KEY);
  });

  it("starts with no sellers", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    expect(sim.ledger().sellers.isEmpty()).toBe(true);
  });
});

describe("registerSeller", () => {
  it("lets the operator register a seller with all counters at zero", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);

    const state = sim.ledger();
    expect(state.sellers.member(NIMMI)).toBe(true);
    expect(state.deliveryCount.lookup(NIMMI).read()).toBe(0n);
    expect(state.reviewCount.lookup(NIMMI).read()).toBe(0n);
    expect(state.ratingSum.lookup(NIMMI).read()).toBe(0n);
  });

  it("rejects a caller who is not the operator", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await expect(sim.registerSeller(STRANGER_KEY, NIMMI)).rejects.toThrow(
      "Only the operator can do this",
    );
    expect(sim.ledger().sellers.member(NIMMI)).toBe(false);
  });

  it("is idempotent: registering twice keeps one seller", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    expect(sim.ledger().sellers.size()).toBe(1n);
  });

  it("keeps sellers separate", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    expect(sim.ledger().sellers.member(OTHER_SELLER)).toBe(false);
    await sim.registerSeller(OPERATOR_KEY, OTHER_SELLER);
    expect(sim.ledger().sellers.size()).toBe(2n);
  });
});

describe("addCommitment", () => {
  const COMMITMENT_A = filledKey(0xa1);
  const COMMITMENT_B = filledKey(0xb2);

  async function deployWithNimmi(): Promise<VerifiedBuyersSimulator> {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    return sim;
  }

  it("adds the commitment to the tree and counts the delivery", async () => {
    const sim = await deployWithNimmi();
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_A);

    const state = sim.ledger();
    expect(state.deliveryCount.lookup(NIMMI).read()).toBe(1n);
    expect(state.commitments.firstFree()).toBe(1n);
    expect(state.commitments.findPathForLeaf(COMMITMENT_A)).toBeDefined();
  });

  it("counts every delivery", async () => {
    const sim = await deployWithNimmi();
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_A);
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_B);
    expect(sim.ledger().deliveryCount.lookup(NIMMI).read()).toBe(2n);
    expect(sim.ledger().commitments.firstFree()).toBe(2n);
  });

  it("only counts deliveries for the right seller", async () => {
    const sim = await deployWithNimmi();
    await sim.registerSeller(OPERATOR_KEY, OTHER_SELLER);
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_A);
    expect(sim.ledger().deliveryCount.lookup(NIMMI).read()).toBe(1n);
    expect(sim.ledger().deliveryCount.lookup(OTHER_SELLER).read()).toBe(0n);
  });

  it("rejects a caller who is not the operator", async () => {
    const sim = await deployWithNimmi();
    await expect(
      sim.addCommitment(STRANGER_KEY, NIMMI, COMMITMENT_A),
    ).rejects.toThrow("Only the operator can do this");
    expect(sim.ledger().deliveryCount.lookup(NIMMI).read()).toBe(0n);
    expect(sim.ledger().commitments.firstFree()).toBe(0n);
  });

  it("rejects a seller who is not registered", async () => {
    const sim = await deployWithNimmi();
    await expect(
      sim.addCommitment(OPERATOR_KEY, OTHER_SELLER, COMMITMENT_A),
    ).rejects.toThrow("Seller is not registered");
    expect(sim.ledger().commitments.firstFree()).toBe(0n);
  });

  it("keeps old tree roots valid after new deliveries", async () => {
    const sim = await deployWithNimmi();
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_A);
    const oldRoot = sim.ledger().commitments.root();
    await sim.addCommitment(OPERATOR_KEY, NIMMI, COMMITMENT_B);
    expect(sim.ledger().commitments.checkRoot(oldRoot)).toBe(true);
  });
});

describe("computeCommitment and computeNullifier", () => {
  const SECRET = filledKey(1);
  const OTHER_SECRET = filledKey(3);
  const { computeCommitment, computeNullifier } = pureCircuits;

  // Pinned test vectors: if these change, every commitment already on chain
  // becomes unusable. Copy them into P2's tests too.
  it("matches the pinned test vectors", () => {
    expect(bytesToHex(computeCommitment(SECRET, NIMMI))).toBe(
      "a815a22b010c14a813ecd1b8f5a120102a6b23a9be6d66cbafd08bce1b1ed141",
    );
    expect(bytesToHex(computeNullifier(SECRET))).toBe(
      "743091d4aa9b11089fa8bb44899d4a63cbdc3a4fcf76ff209ce8942bfb3fbb80",
    );
  });

  it("gives the same answer every time", () => {
    expect(computeCommitment(SECRET, NIMMI)).toEqual(
      computeCommitment(SECRET, NIMMI),
    );
    expect(computeNullifier(SECRET)).toEqual(computeNullifier(SECRET));
  });

  it("ties a commitment to one seller", () => {
    expect(computeCommitment(SECRET, NIMMI)).not.toEqual(
      computeCommitment(SECRET, OTHER_SELLER),
    );
  });

  it("gives different secrets different hashes", () => {
    expect(computeCommitment(SECRET, NIMMI)).not.toEqual(
      computeCommitment(OTHER_SECRET, NIMMI),
    );
    expect(computeNullifier(SECRET)).not.toEqual(
      computeNullifier(OTHER_SECRET),
    );
  });

  it("never reveals the secret or matches the commitment", () => {
    const nullifier = computeNullifier(SECRET);
    expect(nullifier).not.toEqual(SECRET);
    expect(nullifier).not.toEqual(computeCommitment(SECRET, NIMMI));
  });
});

describe("submitReview", () => {
  const { computeCommitment, computeNullifier } = pureCircuits;
  const BUYER_SECRET = filledKey(0x51);
  const OTHER_BUYER_SECRET = filledKey(0x52);
  const REVIEW_HASH = filledKey(0x77);

  /** Nimmi and another seller registered; one delivery from Nimmi to BUYER_SECRET's holder. */
  async function deployWithDelivery(): Promise<VerifiedBuyersSimulator> {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    await sim.registerSeller(OPERATOR_KEY, OTHER_SELLER);
    await sim.addCommitment(
      OPERATOR_KEY,
      NIMMI,
      computeCommitment(BUYER_SECRET, NIMMI),
    );
    return sim;
  }

  it("accepts a valid pass and records the review publicly", async () => {
    const sim = await deployWithDelivery();
    await sim.submitReview(BUYER_SECRET, NIMMI, 5, REVIEW_HASH);

    const state = sim.ledger();
    const nullifier = computeNullifier(BUYER_SECRET);
    expect(state.nullifiers.member(nullifier)).toBe(true);
    expect(state.reviewCount.lookup(NIMMI).read()).toBe(1n);
    expect(state.ratingSum.lookup(NIMMI).read()).toBe(5n);
    expect(state.reviews.lookup(nullifier)).toEqual({
      sellerKey: NIMMI,
      reviewHash: REVIEW_HASH,
      rating: 5n,
    });
  });

  it("rejects a pass used for the wrong seller", async () => {
    const sim = await deployWithDelivery();
    await expect(
      sim.submitReview(BUYER_SECRET, OTHER_SELLER, 5, REVIEW_HASH),
    ).rejects.toThrow("Invalid review pass");
    expect(sim.ledger().reviewCount.lookup(OTHER_SELLER).read()).toBe(0n);
  });

  it("rejects a reused pass", async () => {
    const sim = await deployWithDelivery();
    await sim.submitReview(BUYER_SECRET, NIMMI, 5, REVIEW_HASH);
    await expect(
      sim.submitReview(BUYER_SECRET, NIMMI, 1, filledKey(0x78)),
    ).rejects.toThrow("Review pass already used");
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(1n);
    expect(sim.ledger().ratingSum.lookup(NIMMI).read()).toBe(5n);
  });

  it.each([0, 6])("rejects rating %i", async (rating) => {
    const sim = await deployWithDelivery();
    await expect(
      sim.submitReview(BUYER_SECRET, NIMMI, rating, REVIEW_HASH),
    ).rejects.toThrow("Rating must be between 1 and 5");
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(0n);
  });

  it("rejects a pass that was never delivered", async () => {
    const sim = await deployWithDelivery();
    await expect(
      sim.submitReview(OTHER_BUYER_SECRET, NIMMI, 4, REVIEW_HASH),
    ).rejects.toThrow("Invalid review pass");
  });

  it("rejects a review for an unregistered seller", async () => {
    const sim = await deployWithDelivery();
    await expect(
      sim.submitReview(BUYER_SECRET, filledKey(0xee), 4, REVIEW_HASH),
    ).rejects.toThrow("Seller is not registered");
  });

  it("accepts every rating from 1 to 5 and sums them", async () => {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    const secrets = [1, 2, 3, 4, 5].map((n) => filledKey(0x60 + n));
    for (const secret of secrets) {
      await sim.addCommitment(
        OPERATOR_KEY,
        NIMMI,
        computeCommitment(secret, NIMMI),
      );
    }
    for (const [i, secret] of secrets.entries()) {
      await sim.submitReview(secret, NIMMI, i + 1, REVIEW_HASH);
    }
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(5n);
    expect(sim.ledger().ratingSum.lookup(NIMMI).read()).toBe(15n);
  });

  it("still accepts a pass after more deliveries were added", async () => {
    const sim = await deployWithDelivery();
    for (const n of [1, 2, 3]) {
      await sim.addCommitment(
        OPERATOR_KEY,
        NIMMI,
        computeCommitment(filledKey(0x90 + n), NIMMI),
      );
    }
    await sim.submitReview(BUYER_SECRET, NIMMI, 4, REVIEW_HASH);
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(1n);
  });

  it("does not reveal which delivery a review came from", async () => {
    const sim = await deployWithDelivery();
    await sim.submitReview(BUYER_SECRET, NIMMI, 5, REVIEW_HASH);
    const record = sim.ledger().reviews.lookup(computeNullifier(BUYER_SECRET));
    const commitment = computeCommitment(BUYER_SECRET, NIMMI);
    expect(Object.values(record)).not.toContainEqual(commitment);
    expect(Object.values(record)).not.toContainEqual(BUYER_SECRET);
  });
});

describe("edge cases", () => {
  const { computeCommitment, computeNullifier } = pureCircuits;
  const SECRET = filledKey(0xc1);
  const OTHER_SECRET = filledKey(0xc2);
  const REVIEW_HASH = filledKey(0x77);

  async function deployWithBothSellers(): Promise<VerifiedBuyersSimulator> {
    const sim = await VerifiedBuyersSimulator.deploy(OPERATOR_KEY);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);
    await sim.registerSeller(OPERATOR_KEY, OTHER_SELLER);
    return sim;
  }

  it("allows only one review even if a delivery is recorded twice", async () => {
    const sim = await deployWithBothSellers();
    const commitment = computeCommitment(SECRET, NIMMI);
    await sim.addCommitment(OPERATOR_KEY, NIMMI, commitment);
    await sim.addCommitment(OPERATOR_KEY, NIMMI, commitment);
    await sim.submitReview(SECRET, NIMMI, 5, REVIEW_HASH);
    await expect(
      sim.submitReview(SECRET, NIMMI, 5, REVIEW_HASH),
    ).rejects.toThrow("Review pass already used");
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(1n);
  });

  it("keeps a seller's counters when they are registered again", async () => {
    const sim = await deployWithBothSellers();
    await sim.addCommitment(
      OPERATOR_KEY,
      NIMMI,
      computeCommitment(SECRET, NIMMI),
    );
    await sim.submitReview(SECRET, NIMMI, 4, REVIEW_HASH);
    await sim.registerSeller(OPERATOR_KEY, NIMMI);

    const state = sim.ledger();
    expect(state.deliveryCount.lookup(NIMMI).read()).toBe(1n);
    expect(state.reviewCount.lookup(NIMMI).read()).toBe(1n);
    expect(state.ratingSum.lookup(NIMMI).read()).toBe(4n);
  });

  it("lets one secret review only once, even across sellers", async () => {
    // The server always makes a fresh secret per delivery, so this never happens
    // in practice; the test documents that a nullifier is global, not per seller.
    const sim = await deployWithBothSellers();
    await sim.addCommitment(
      OPERATOR_KEY,
      NIMMI,
      computeCommitment(SECRET, NIMMI),
    );
    await sim.addCommitment(
      OPERATOR_KEY,
      OTHER_SELLER,
      computeCommitment(SECRET, OTHER_SELLER),
    );
    await sim.submitReview(SECRET, NIMMI, 5, REVIEW_HASH);
    await expect(
      sim.submitReview(SECRET, OTHER_SELLER, 5, REVIEW_HASH),
    ).rejects.toThrow("Review pass already used");
  });

  it("rejects a cheating buyer who supplies another buyer's Merkle path", async () => {
    const sim = await deployWithBothSellers();
    const realCommitment = computeCommitment(SECRET, NIMMI);
    await sim.addCommitment(OPERATOR_KEY, NIMMI, realCommitment);
    // The cheater doesn't know SECRET, so they hand the contract the path
    // of the real buyer's commitment instead of their own.
    sim.useWitnesses({
      ...witnesses,
      commitmentPath: ({ privateState, ledger: state }) => [
        privateState,
        state.commitments.findPathForLeaf(realCommitment)!,
      ],
    });
    await expect(
      sim.submitReview(OTHER_SECRET, NIMMI, 1, REVIEW_HASH),
    ).rejects.toThrow("Invalid review pass");
    expect(sim.ledger().reviewCount.lookup(NIMMI).read()).toBe(0n);
  });

  it("rejects the largest possible rating value (255)", async () => {
    const sim = await deployWithBothSellers();
    await sim.addCommitment(
      OPERATOR_KEY,
      NIMMI,
      computeCommitment(SECRET, NIMMI),
    );
    await expect(
      sim.submitReview(SECRET, NIMMI, 255, REVIEW_HASH),
    ).rejects.toThrow("Rating must be between 1 and 5");
  });

  it("doesn't let the operator key post reviews", async () => {
    const sim = await deployWithBothSellers();
    await sim.addCommitment(
      OPERATOR_KEY,
      NIMMI,
      computeCommitment(SECRET, NIMMI),
    );
    await expect(
      sim.submitReview(OPERATOR_KEY, NIMMI, 5, REVIEW_HASH),
    ).rejects.toThrow("Invalid review pass");
  });
});
