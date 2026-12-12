import { describe, expect, it } from "vitest";
import { pureCircuits } from "../managed/contract/index.js";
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
