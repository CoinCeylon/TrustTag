/**
 * Decodes the VerifiedBuyers public ledger from the indexer's hex contract state, using the
 * contract's own `ledger()` (P1's compiled output) and the Compact runtime.
 */
import { ContractState } from "@midnight-ntwrk/compact-runtime";
import { ledger } from "@trusttag/midnight-contract";
import { TrustTagError, type Hex32 } from "@trusttag/shared";
import { bytesToHex, hexToBytes } from "@noble/hashes/utils";
import type { MidnightSellerState } from "../types.js";

/** One public review record, keyed by its nullifier on the ledger. */
export interface LedgerReview {
  sellerKey: Hex32;
  reviewHash: Hex32;
  rating: number;
}

/** The parts of the public ledger midnight-client reads. */
export interface DecodedLedger {
  operatorKeyHash: Hex32;
  sellers: Map<Hex32, MidnightSellerState>;
  reviews: Map<Hex32, LedgerReview>;
}

/** Turns the indexer's hex `state` into sellers, counters and reviews. */
export function decodeLedgerState(stateHex: string): DecodedLedger {
  let state: ReturnType<typeof ledger>;
  try {
    state = ledger(ContractState.deserialize(hexToBytes(stateHex)).data);
  } catch {
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "Midnight indexer returned a contract state that could not be decoded. Is MIDNIGHT_CONTRACT_ADDRESS the VerifiedBuyers contract?",
    );
  }

  const sellers = new Map<Hex32, MidnightSellerState>();
  for (const key of state.sellers) {
    sellers.set(bytesToHex(key), {
      registered: true,
      deliveryCount: Number(state.deliveryCount.lookup(key).read()),
      reviewCount: Number(state.reviewCount.lookup(key).read()),
      ratingSum: Number(state.ratingSum.lookup(key).read()),
    });
  }

  const reviews = new Map<Hex32, LedgerReview>();
  for (const [nullifier, record] of state.reviews) {
    reviews.set(bytesToHex(nullifier), {
      sellerKey: bytesToHex(record.sellerKey),
      reviewHash: bytesToHex(record.reviewHash),
      rating: Number(record.rating),
    });
  }

  return {
    operatorKeyHash: bytesToHex(state.operatorKeyHash),
    sellers,
    reviews,
  };
}
