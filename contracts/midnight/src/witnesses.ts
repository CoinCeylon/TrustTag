// The private inputs ("witnesses") of VerifiedBuyers, shared by the tests and the deploy script.
// P2's midnight-client must supply the same three functions.
import type { Witnesses } from "../managed/contract/index.js";

/** What the caller keeps privately. Fields a caller doesn't need are 32 zero bytes. */
export interface VerifiedBuyersPrivateState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

/** 32 zero bytes, used for private inputs a caller doesn't have. */
export const ZERO_KEY = new Uint8Array(32);

/** Witness implementations: read secrets from private state, find the Merkle path in the public tree. */
export const witnesses: Witnesses<VerifiedBuyersPrivateState> = {
  operatorSecretKey: ({ privateState }) => [
    privateState,
    privateState.operatorSecretKey,
  ],
  reviewSecret: ({ privateState }) => [privateState, privateState.reviewSecret],
  // If the commitment isn't in the tree, return a path that can't match any root,
  // so the contract rejects it as "Invalid review pass".
  commitmentPath: ({ privateState, ledger }, commitment) => [
    privateState,
    ledger.commitments.findPathForLeaf(commitment) ??
      ledger.commitments.pathForLeaf(0n, commitment),
  ],
};
