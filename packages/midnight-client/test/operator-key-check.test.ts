import { describe, expect, it } from "vitest";
import {
  isOperatorSeed,
  operatorKeyHashFor,
} from "../src/real/operator-key-check.js";

describe("operator key check", () => {
  it("gives a stable 32-byte hash per seed, different for different seeds", async () => {
    const a = await operatorKeyHashFor("01".repeat(32));
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await operatorKeyHashFor("01".repeat(32))).toBe(a);
    expect(await operatorKeyHashFor("02".repeat(32))).not.toBe(a);
  });

  it("matches only the seed that produced the on-chain hash", async () => {
    const onChain = await operatorKeyHashFor("0f".repeat(32));
    expect(await isOperatorSeed("0f".repeat(32), onChain)).toBe(true);
    expect(await isOperatorSeed("0e".repeat(32), onChain)).toBe(false);
  });

  it("rejects a seed that isn't 64 hex characters, without echoing it", async () => {
    await expect(operatorKeyHashFor("hello")).rejects.toThrow(
      /MIDNIGHT_OPERATOR_SEED must be 64/,
    );
  });
});
