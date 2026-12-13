/**
 * Decodes raw Midnight contract state bytes into the review log and per-seller counters.
 * Uses only the published @trusttag/midnight-contract package and compact-runtime.
 */
import * as compactRuntime from '@midnight-ntwrk/compact-runtime';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { sortReviewLog, type ReviewLogEntry } from '@trusttag/anchor-core';
import { ledger, type Ledger } from '@trusttag/midnight-contract';
import { TrustTagError, type Hex32, type MidnightSellerState } from '@trusttag/shared';

/** Decoded public ledger contents of VerifiedBuyers. */
export interface DecodedLedger {
  entries: ReviewLogEntry[];
  sellers: Record<Hex32, MidnightSellerState>;
}

function readCounter(
  map: { member(key: Uint8Array): boolean; lookup(key: Uint8Array): { read(): bigint } },
  key: Uint8Array,
): number {
  if (!map.member(key)) return 0;
  return Number(map.lookup(key).read());
}

/** Extracts the sorted review log and per-seller counters from a decoded VerifiedBuyers ledger. */
export function decodeLedger(state: Ledger): DecodedLedger {
  const sellers: Record<Hex32, MidnightSellerState> = {};
  for (const sellerBytes of state.sellers) {
    const sellerKey = bytesToHex(sellerBytes);
    sellers[sellerKey] = {
      registered: true,
      deliveryCount: readCounter(state.deliveryCount, sellerBytes),
      reviewCount: readCounter(state.reviewCount, sellerBytes),
      ratingSum: readCounter(state.ratingSum, sellerBytes),
    };
  }

  const rawEntries: ReviewLogEntry[] = [];
  for (const [nullifierBytes, record] of state.reviews) {
    rawEntries.push({
      sellerKey: bytesToHex(record.sellerKey),
      nullifier: bytesToHex(nullifierBytes),
      reviewHash: bytesToHex(record.reviewHash),
      rating: Number(record.rating),
    });
  }

  return {
    entries: sortReviewLog(rawEntries),
    sellers,
  };
}

const HEX_PATTERN = /^(?:[0-9a-f]{2})+$/i;

/** Deserializes a hex-encoded ContractState returned by the Midnight indexer into reviews and counters. */
export function decodeContractStateHex(stateHex: string): DecodedLedger {
  const clean = stateHex.startsWith('0x') ? stateHex.slice(2) : stateHex;
  if (!HEX_PATTERN.test(clean)) {
    throw new TrustTagError('CHAIN_UNAVAILABLE', 'Midnight indexer returned non-hex contract state.');
  }
  try {
    const bytes = hexToBytes(clean);
    const contractState = compactRuntime.ContractState.deserialize(bytes);
    return decodeLedger(ledger(contractState.data));
  } catch (err) {
    if (err instanceof TrustTagError) throw err;
    const message = err instanceof Error ? err.message : String(err);
    throw new TrustTagError('CHAIN_UNAVAILABLE', `Failed to decode Midnight contract state: ${message}`);
  }
}
