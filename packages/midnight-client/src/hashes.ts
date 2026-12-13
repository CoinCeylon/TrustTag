/**
 * Commitment and nullifier hashes, computed by the contract's own pure circuits (P1's
 * compiled VerifiedBuyers). Never re-implement these: one different byte and the contract
 * rejects every review. Server-side only (pulls in the Compact runtime).
 */
import { pureCircuits } from "@trusttag/midnight-contract";
import { isHex32, TrustTagError, type Hex32 } from "@trusttag/shared";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";

/** Converts a Hex32 string to 32 bytes, rejecting anything that isn't 64 lowercase hex chars. */
export function hex32ToBytes(value: string, name: string): Uint8Array {
  if (!isHex32(value)) {
    throw new TrustTagError(
      "VALIDATION_FAILED",
      `${name} must be 64 lowercase hex characters.`,
    );
  }
  return hexToBytes(value);
}

/** commitment = contract hash("trusttag:commitment", secret, sellerKey). */
export function computeCommitment(secret: Hex32, sellerKey: Hex32): Hex32 {
  return bytesToHex(
    pureCircuits.computeCommitment(
      hex32ToBytes(secret, "secret"),
      hex32ToBytes(sellerKey, "sellerKey"),
    ),
  );
}

/** nullifier = contract hash("trusttag:nullifier", secret). */
export function computeNullifier(secret: Hex32): Hex32 {
  return bytesToHex(
    pureCircuits.computeNullifier(hex32ToBytes(secret, "secret")),
  );
}
