// Runs the compiled VerifiedBuyers contract in memory, with no network and no proofs.
// Each call starts from the ledger state the previous call left behind, like the real chain.
import * as RT from "@midnight-ntwrk/compact-runtime";
import {
  Contract,
  ledger,
  type Ledger,
  type Witnesses,
} from "../managed/contract/index.js";

/** What the caller keeps privately. Unused fields are just zeros. */
export interface CallerPrivateState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

const COIN_PUBLIC_KEY = "0".repeat(64);
const ZEROS = new Uint8Array(32);

/** The private inputs, the same way P2's real client must supply them. */
export const witnesses: Witnesses<CallerPrivateState> = {
  operatorSecretKey: ({ privateState }) => [
    privateState,
    privateState.operatorSecretKey,
  ],
  reviewSecret: ({ privateState }) => [privateState, privateState.reviewSecret],
  // Look the commitment up in the public tree. If it isn't there, return a path
  // that can't match any root, so the contract rejects it as "Invalid review pass".
  commitmentPath: ({ privateState, ledger: state }, commitment) => [
    privateState,
    state.commitments.findPathForLeaf(commitment) ??
      state.commitments.pathForLeaf(0n, commitment),
  ],
};

type ImpureCircuitId = "registerSeller" | "addCommitment" | "submitReview";

/** In-memory copy of one deployed VerifiedBuyers contract. */
export class VerifiedBuyersSimulator {
  private readonly contract = new Contract(witnesses);
  private readonly address = RT.sampleContractAddress();
  private state: RT.ChargedState;

  private constructor(state: RT.ChargedState) {
    this.state = state;
  }

  /** Deploys the contract; the given key becomes the operator key. */
  static async deploy(
    operatorSecretKey: Uint8Array,
  ): Promise<VerifiedBuyersSimulator> {
    const contract = new Contract(witnesses);
    const result = await contract.initialState(
      RT.createConstructorContext(
        { operatorSecretKey, reviewSecret: ZEROS },
        COIN_PUBLIC_KEY,
      ),
    );
    return new VerifiedBuyersSimulator(result.currentContractState.data);
  }

  /** The current public ledger. */
  ledger(): Ledger {
    return ledger(this.state);
  }

  /** Calls registerSeller as whoever holds `operatorSecretKey`. */
  async registerSeller(
    operatorSecretKey: Uint8Array,
    sellerKey: Uint8Array,
  ): Promise<void> {
    const context = this.context("registerSeller", { operatorSecretKey });
    const result = await this.contract.impureCircuits.registerSeller(
      context,
      sellerKey,
    );
    this.state = result.context.callContext.currentQueryContext.state;
  }

  /** Calls addCommitment as whoever holds `operatorSecretKey`. */
  async addCommitment(
    operatorSecretKey: Uint8Array,
    sellerKey: Uint8Array,
    commitment: Uint8Array,
  ): Promise<void> {
    const context = this.context("addCommitment", { operatorSecretKey });
    const result = await this.contract.impureCircuits.addCommitment(
      context,
      sellerKey,
      commitment,
    );
    this.state = result.context.callContext.currentQueryContext.state;
  }

  /** Calls submitReview as a buyer holding `reviewSecret`. */
  async submitReview(
    reviewSecret: Uint8Array,
    sellerKey: Uint8Array,
    rating: number,
    reviewHash: Uint8Array,
  ): Promise<void> {
    const context = this.context("submitReview", { reviewSecret });
    const result = await this.contract.impureCircuits.submitReview(
      context,
      sellerKey,
      BigInt(rating),
      reviewHash,
    );
    this.state = result.context.callContext.currentQueryContext.state;
  }

  private context(
    circuitId: ImpureCircuitId,
    secrets: Partial<CallerPrivateState>,
  ): RT.CircuitContext<CallerPrivateState> {
    return RT.createCircuitContext({
      circuitId,
      contractAddress: this.address,
      coinPublicKeyOrZswapState: COIN_PUBLIC_KEY,
      contractState: this.state,
      privateState: {
        operatorSecretKey: secrets.operatorSecretKey ?? ZEROS,
        reviewSecret: secrets.reviewSecret ?? ZEROS,
      },
    });
  }
}

/** Turns a 64-char hex string (our Hex32 format) into the 32 bytes the contract expects. */
export function hexToBytes(hex: string): Uint8Array {
  const pairs = hex.match(/../g) ?? [];
  return Uint8Array.from(pairs, (pair) => parseInt(pair, 16));
}

/** Turns 32 bytes back into our Hex32 format (64 lowercase hex chars). */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 32 bytes all set to `n`; handy for test keys. */
export function filledKey(n: number): Uint8Array {
  return new Uint8Array(32).fill(n);
}
