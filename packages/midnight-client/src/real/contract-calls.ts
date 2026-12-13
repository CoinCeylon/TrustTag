/**
 * The three VerifiedBuyers circuit calls, sent as real Midnight transactions with Midnight.js.
 * Witnesses follow contracts/midnight/README.md → "Witnesses P2's client must supply".
 */
import { findDeployedContract } from "@midnightntwrk/midnight-js-contracts";
import { CompiledContract } from "@midnightntwrk/midnight-js-protocol/v9/compact-js";
import type { MidnightProviders } from "@midnightntwrk/midnight-js-types";
import { Contract, type Witnesses } from "@trusttag/midnight-contract";
import { hexToBytes } from "@noble/hashes/utils";
import type { Logger } from "pino";
import {
  buildProviders,
  contractAssetsDir,
  startOperatorWallet,
  type OperatorConfig,
} from "./providers.js";

/** What the operator keeps privately for the circuits. Unused fields are 32 zero bytes. */
interface OperatorPrivateState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

const ZERO_KEY = new Uint8Array(32);
const PRIVATE_STATE_ID = "trusttagOperator";

const witnesses: Witnesses<OperatorPrivateState> = {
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

/** Sends circuit calls and returns the transaction ID. Byte inputs are 32 bytes each. */
export interface ContractCalls {
  registerSeller(sellerKey: Uint8Array): Promise<string>;
  addCommitment(sellerKey: Uint8Array, commitment: Uint8Array): Promise<string>;
  /** Puts the secret in private state for this one call only, then wipes it. */
  submitReview(input: {
    secret: Uint8Array;
    sellerKey: Uint8Array;
    rating: bigint;
    reviewHash: Uint8Array;
  }): Promise<string>;
}

type CallResult = { public: { txId: string } };
type FoundContract = {
  callTx: {
    registerSeller(sellerKey: Uint8Array): Promise<CallResult>;
    addCommitment(
      sellerKey: Uint8Array,
      commitment: Uint8Array,
    ): Promise<CallResult>;
    submitReview(
      sellerKey: Uint8Array,
      rating: bigint,
      reviewHash: Uint8Array,
    ): Promise<CallResult>;
  };
};

/** Starts the operator wallet and finds P1's deployed contract. Takes minutes on first sync. */
export async function connectContractCalls(
  config: OperatorConfig,
  logger: Logger,
): Promise<ContractCalls> {
  const wallet = await startOperatorWallet(logger, config);
  const providers: MidnightProviders = buildProviders(wallet, config);
  const operatorState: OperatorPrivateState = {
    operatorSecretKey: hexToBytes(config.operatorSeedHex),
    reviewSecret: ZERO_KEY,
  };
  const compiledContract = CompiledContract.make(
    "VerifiedBuyers",
    Contract,
  ).pipe(
    CompiledContract.withWitnesses(witnesses),
    CompiledContract.withCompiledFileAssets(contractAssetsDir()),
  );
  const found = (await findDeployedContract(providers, {
    compiledContract,
    contractAddress: config.contractAddress,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState: operatorState,
  } as never)) as unknown as FoundContract;
  logger.info("Connected to the VerifiedBuyers contract");

  const setPrivateState = (state: OperatorPrivateState) =>
    providers.privateStateProvider
      .forContract(config.contractAddress as never)
      .set(PRIVATE_STATE_ID, state as never);

  return {
    async registerSeller(sellerKey) {
      return (await found.callTx.registerSeller(sellerKey)).public.txId;
    },
    async addCommitment(sellerKey, commitment) {
      return (await found.callTx.addCommitment(sellerKey, commitment)).public
        .txId;
    },
    async submitReview({ secret, sellerKey, rating, reviewHash }) {
      await setPrivateState({ ...operatorState, reviewSecret: secret });
      try {
        return (await found.callTx.submitReview(sellerKey, rating, reviewHash))
          .public.txId;
      } finally {
        await setPrivateState(operatorState);
      }
    },
  };
}
