/**
 * The private inputs ("witnesses") our client gives the VerifiedBuyers circuits, per
 * contracts/midnight/README.md → "Witnesses P2's client must supply". Shared by the real
 * contract calls and the contract parity test, so both run the same code.
 */
import type { Witnesses } from "@trusttag/midnight-contract";

/** What the caller keeps privately for the circuits. Unused fields are 32 zero bytes. */
export interface CallerPrivateState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

/** 32 zero bytes, for whichever secret a call doesn't use. */
export const ZERO_KEY = new Uint8Array(32);

/** Witness functions: hand over the secrets and the commitment's Merkle path. */
export const witnesses: Witnesses<CallerPrivateState> = {
  operatorSecretKey: ({ privateState }) => [
    privateState,
    privateState.operatorSecretKey,
  ],
  reviewSecret: ({ privateState }) => [privateState, privateState.reviewSecret],
  // Not in the tree → a path that matches no root, so the contract says "Invalid review pass".
  commitmentPath: ({ privateState, ledger }, commitment) => [
    privateState,
    ledger.commitments.findPathForLeaf(commitment) ??
      ledger.commitments.pathForLeaf(0n, commitment),
  ],
};
