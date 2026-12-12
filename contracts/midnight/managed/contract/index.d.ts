import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export type ReviewRecord = { sellerKey: Uint8Array;
                             reviewHash: Uint8Array;
                             rating: bigint
                           };

export type Witnesses<PS> = {
  operatorSecretKey(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  reviewSecret(context: __compactRuntime.WitnessContext<Ledger, PS>): [PS, Uint8Array];
  commitmentPath(context: __compactRuntime.WitnessContext<Ledger, PS>,
                 commitment_0: Uint8Array): [PS, { leaf: Uint8Array,
                                                   path: { sibling: { field: bigint
                                                                    },
                                                           goes_left: boolean
                                                         }[]
                                                 }];
}

export type ImpureCircuits<PS> = {
  registerSeller(context: __compactRuntime.CircuitContext<PS>,
                 sellerKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addCommitment(context: __compactRuntime.CircuitContext<PS>,
                sellerKey_0: Uint8Array,
                commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitReview(context: __compactRuntime.CircuitContext<PS>,
               sellerKey_0: Uint8Array,
               rating_0: bigint,
               reviewHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  registerSeller(context: __compactRuntime.CircuitContext<PS>,
                 sellerKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addCommitment(context: __compactRuntime.CircuitContext<PS>,
                sellerKey_0: Uint8Array,
                commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitReview(context: __compactRuntime.CircuitContext<PS>,
               sellerKey_0: Uint8Array,
               rating_0: bigint,
               reviewHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
  computeCommitment(secret_0: Uint8Array, sellerKey_0: Uint8Array): Uint8Array;
  computeNullifier(secret_0: Uint8Array): Uint8Array;
}

export type Circuits<PS> = {
  computeCommitment(context: __compactRuntime.CircuitContext<PS>,
                    secret_0: Uint8Array,
                    sellerKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  computeNullifier(context: __compactRuntime.CircuitContext<PS>,
                   secret_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  registerSeller(context: __compactRuntime.CircuitContext<PS>,
                 sellerKey_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  addCommitment(context: __compactRuntime.CircuitContext<PS>,
                sellerKey_0: Uint8Array,
                commitment_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  submitReview(context: __compactRuntime.CircuitContext<PS>,
               sellerKey_0: Uint8Array,
               rating_0: bigint,
               reviewHash_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  readonly operatorKeyHash: Uint8Array;
  sellers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  deliveryCount: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  reviewCount: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  ratingSum: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): { read(): bigint }
  };
  commitments: {
    isFull(): boolean;
    checkRoot(rt_0: { field: bigint }): boolean;
    root(): __compactRuntime.MerkleTreeDigest;
    firstFree(): bigint;
    pathForLeaf(index_0: bigint, leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array>;
    findPathForLeaf(leaf_0: Uint8Array): __compactRuntime.MerkleTreePath<Uint8Array> | undefined;
    history(): Iterator<__compactRuntime.MerkleTreeDigest>
  };
  nullifiers: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  reviews: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): ReviewRecord;
    [Symbol.iterator](): Iterator<[Uint8Array, ReviewRecord]>
  };
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
