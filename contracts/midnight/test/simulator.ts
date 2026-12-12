// Runs the compiled VerifiedBuyers contract in memory, with no network and no proofs.
// Each call starts from the ledger state the previous call left behind, like the real chain.
import * as RT from "@midnight-ntwrk/compact-runtime";
import {
  Contract,
  ledger,
  type Ledger,
  type Witnesses,
} from "../managed/contract/index.js";

/** What the caller keeps privately: for now only the operator secret key. */
export interface CallerPrivateState {
  operatorSecretKey: Uint8Array;
}

const COIN_PUBLIC_KEY = "0".repeat(64);

const witnesses: Witnesses<CallerPrivateState> = {
  operatorSecretKey: ({ privateState }) => [
    privateState,
    privateState.operatorSecretKey,
  ],
};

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
      RT.createConstructorContext({ operatorSecretKey }, COIN_PUBLIC_KEY),
    );
    return new VerifiedBuyersSimulator(result.currentContractState.data);
  }

  /** The current public ledger. */
  ledger(): Ledger {
    return ledger(this.state);
  }

  /** Calls registerSeller as whoever holds `callerSecretKey`. */
  async registerSeller(
    callerSecretKey: Uint8Array,
    sellerKey: Uint8Array,
  ): Promise<void> {
    const context = this.context("registerSeller", callerSecretKey);
    const result = await this.contract.impureCircuits.registerSeller(
      context,
      sellerKey,
    );
    this.state = result.context.callContext.currentQueryContext.state;
  }

  /** Calls addCommitment as whoever holds `callerSecretKey`. */
  async addCommitment(
    callerSecretKey: Uint8Array,
    sellerKey: Uint8Array,
    commitment: Uint8Array,
  ): Promise<void> {
    const context = this.context("addCommitment", callerSecretKey);
    const result = await this.contract.impureCircuits.addCommitment(
      context,
      sellerKey,
      commitment,
    );
    this.state = result.context.callContext.currentQueryContext.state;
  }

  private context(
    circuitId: string,
    callerSecretKey: Uint8Array,
  ): RT.CircuitContext<CallerPrivateState> {
    return RT.createCircuitContext({
      circuitId,
      contractAddress: this.address,
      coinPublicKeyOrZswapState: COIN_PUBLIC_KEY,
      contractState: this.state,
      privateState: { operatorSecretKey: callerSecretKey },
    });
  }
}

/** Turns a 64-char hex string (our Hex32 format) into the 32 bytes the contract expects. */
export function hexToBytes(hex: string): Uint8Array {
  const pairs = hex.match(/../g) ?? [];
  return Uint8Array.from(pairs, (pair) => parseInt(pair, 16));
}

/** 32 bytes all set to `n`; handy for test keys. */
export function filledKey(n: number): Uint8Array {
  return new Uint8Array(32).fill(n);
}

/** Turns 32 bytes back into our Hex32 format (64 lowercase hex chars). */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
