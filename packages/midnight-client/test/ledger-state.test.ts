import { readFileSync } from "node:fs";
import { TrustTagError } from "@trusttag/shared";
import { describe, expect, it } from "vitest";
import { decodeLedgerState } from "../src/real/ledger-state.js";

/** Contract state of P1's Preview deployment right after deploy (block 513187). */
const DEPLOY_STATE = readFileSync(
  new URL("./fixtures/preview-deploy-state.hex", import.meta.url),
  "utf8",
).trim();

describe("decodeLedgerState", () => {
  it("decodes the real Preview contract state with the contract's ledger()", () => {
    const decoded = decodeLedgerState(DEPLOY_STATE);
    expect(decoded.operatorKeyHash).toMatch(/^360e66530c81[0-9a-f]{52}$/);
    expect(decoded.sellers.size).toBe(0);
    expect(decoded.reviews.size).toBe(0);
  });

  it("rejects something that is not a VerifiedBuyers state", () => {
    expect(() => decodeLedgerState("00ff")).toThrow(TrustTagError);
  });
});
