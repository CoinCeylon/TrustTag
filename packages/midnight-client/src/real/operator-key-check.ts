/**
 * Checks whether a seed is the contract's operator key, without sending it anywhere. Runs the
 * contract's own constructor locally (as P1's deploy did) and compares the stored operatorKeyHash.
 */
import { createConstructorContext } from "@midnight-ntwrk/compact-runtime";
import { Contract, ledger, type Witnesses } from "@trusttag/midnight-contract";
import { type Hex32 } from "@trusttag/shared";
import { bytesToHex } from "@noble/hashes/utils";
import { hex32ToBytes } from "../hashes.js";

interface KeyOnlyState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

const ZERO_KEY = new Uint8Array(32);
const NO_COIN_KEY = "0".repeat(64);

const keyOnlyWitnesses: Witnesses<KeyOnlyState> = {
  operatorSecretKey: ({ privateState }) => [
    privateState,
    privateState.operatorSecretKey,
  ],
  reviewSecret: ({ privateState }) => [privateState, privateState.reviewSecret],
  commitmentPath: ({ privateState, ledger: l }, commitment) => [
    privateState,
    l.commitments.pathForLeaf(0n, commitment),
  ],
};

/** The operatorKeyHash a deploy with this seed would store (computed by the contract itself). */
export async function operatorKeyHashFor(seedHex: string): Promise<Hex32> {
  const result = await new Contract(keyOnlyWitnesses).initialState(
    createConstructorContext(
      {
        operatorSecretKey: hex32ToBytes(seedHex, "MIDNIGHT_OPERATOR_SEED"),
        reviewSecret: ZERO_KEY,
      },
      NO_COIN_KEY,
    ),
  );
  return bytesToHex(ledger(result.currentContractState.data).operatorKeyHash);
}

/** True if this seed is the operator key of the deployed contract. */
export async function isOperatorSeed(
  seedHex: string,
  onChainOperatorKeyHash: Hex32,
): Promise<boolean> {
  return (await operatorKeyHashFor(seedHex)) === onChainOperatorKeyHash;
}
