import { describe, expect, it } from "vitest";
import { VerifiedBuyersSimulator, filledKey, hexToBytes } from "./simulator.js";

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
