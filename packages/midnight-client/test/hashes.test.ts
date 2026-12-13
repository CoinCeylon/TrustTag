import { sellerKeyFromSlug, TrustTagError } from "@trusttag/shared";
import { describe, expect, it } from "vitest";
import { computeCommitment, computeNullifier } from "../src/hashes.js";

const SECRET_01 = "01".repeat(32);
const NIMMI = sellerKeyFromSlug("nimmis-batiks");

describe("hashes (contract pure circuits)", () => {
  it("matches the commitment test vector pinned by P1", () => {
    expect(computeCommitment(SECRET_01, NIMMI)).toBe(
      "a815a22b010c14a813ecd1b8f5a120102a6b23a9be6d66cbafd08bce1b1ed141",
    );
  });

  it("matches the nullifier test vector pinned by P1", () => {
    expect(computeNullifier(SECRET_01)).toBe(
      "743091d4aa9b11089fa8bb44899d4a63cbdc3a4fcf76ff209ce8942bfb3fbb80",
    );
  });

  it("ties the commitment to one seller", () => {
    expect(computeCommitment(SECRET_01, NIMMI)).not.toBe(
      computeCommitment(SECRET_01, sellerKeyFromSlug("other-seller")),
    );
  });

  it("rejects input that is not Hex32", () => {
    expect(() => computeNullifier("0x01")).toThrow(TrustTagError);
    expect(() => computeCommitment(SECRET_01, NIMMI.toUpperCase())).toThrow(
      TrustTagError,
    );
  });
});
