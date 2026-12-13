/**
 * Builds a real serialized VerifiedBuyers ContractState in memory for reader tests.
 * Imports @trusttag/midnight-contract only through its public package entry point.
 */
import * as RT from '@midnight-ntwrk/compact-runtime';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { Contract, pureCircuits, type Witnesses } from '@trusttag/midnight-contract';
import { hashReview, sellerKeyFromSlug } from '@trusttag/shared';

interface TestPrivateState {
  operatorSecretKey: Uint8Array;
  reviewSecret: Uint8Array;
}

const ZERO = new Uint8Array(32);
const COIN_PUBLIC_KEY = '0'.repeat(64);

const witnesses: Witnesses<TestPrivateState> = {
  operatorSecretKey: ({ privateState }) => [privateState, privateState.operatorSecretKey],
  reviewSecret: ({ privateState }) => [privateState, privateState.reviewSecret],
  commitmentPath: ({ ledger, privateState }, commitment) => {
    const path = ledger.commitments.findPathForLeaf(commitment);
    if (!path) throw new Error('Commitment not found in test tree');
    return [privateState, path];
  },
};

/** Deploys a fresh contract in memory, registers a seller, records two deliveries and one review, and returns serialized hex. */
export async function buildSampleContractStateHex(): Promise<{
  stateHex: string;
  sellerKey: string;
  nullifier: string;
  reviewHash: string;
}> {
  const operatorKey = new Uint8Array(32).fill(7);
  const contract = new Contract(witnesses);
  const address = RT.sampleContractAddress();
  const initial = await contract.initialState(
    RT.createConstructorContext({ operatorSecretKey: operatorKey, reviewSecret: ZERO }, COIN_PUBLIC_KEY),
  );
  const contractState = initial.currentContractState;
  let charged = contractState.data;

  const ctx = (
    circuitId: 'registerSeller' | 'addCommitment' | 'submitReview',
    privateState: TestPrivateState,
  ): RT.CircuitContext<TestPrivateState> =>
    RT.createCircuitContext({
      circuitId,
      contractAddress: address,
      coinPublicKeyOrZswapState: COIN_PUBLIC_KEY,
      contractState: charged,
      privateState,
    });

  const sellerKey = sellerKeyFromSlug('nimmis-batiks');
  const sellerBytes = hexToBytes(sellerKey);

  // Register seller
  charged = (
    await contract.impureCircuits.registerSeller(
      ctx('registerSeller', { operatorSecretKey: operatorKey, reviewSecret: ZERO }),
      sellerBytes,
    )
  ).context.callContext.currentQueryContext.state;

  // Two verified deliveries
  const secret1 = new Uint8Array(32).fill(1);
  const secret2 = new Uint8Array(32).fill(2);
  const commit1 = pureCircuits.computeCommitment(secret1, sellerBytes);
  const commit2 = pureCircuits.computeCommitment(secret2, sellerBytes);

  for (const commit of [commit1, commit2]) {
    charged = (
      await contract.impureCircuits.addCommitment(
        ctx('addCommitment', { operatorSecretKey: operatorKey, reviewSecret: ZERO }),
        sellerBytes,
        commit,
      )
    ).context.callContext.currentQueryContext.state;
  }

  // One buyer submits a 5-star review
  const reviewHash = hashReview({ sellerSlug: 'nimmis-batiks', rating: 5, text: 'Lovely saree!' });
  charged = (
    await contract.impureCircuits.submitReview(
      ctx('submitReview', { operatorSecretKey: ZERO, reviewSecret: secret1 }),
      sellerBytes,
      5n,
      hexToBytes(reviewHash),
    )
  ).context.callContext.currentQueryContext.state;

  contractState.data = charged;
  const stateHex = bytesToHex(contractState.serialize());
  const nullifier = bytesToHex(pureCircuits.computeNullifier(secret1));

  return { stateHex, sellerKey, nullifier, reviewHash };
}
