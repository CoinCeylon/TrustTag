/**
 * Merkle root ("fingerprint") of the review log.
 *
 * - leaf  = sha256(0x00 || utf8(canonicalEntry(entry)))
 * - node  = sha256(0x01 || left || right)
 * - Entries are sorted by nullifier first. An odd node at the end of a level moves up unchanged.
 * - Empty log: sha256(utf8("trusttag:anchor:empty:v1")).
 *
 * The 0x00 / 0x01 prefixes stop anyone passing off an inner node as a review.
 */
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, concatBytes, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
import type { Hex32 } from '@trusttag/shared';
import { ANCHOR_FORMAT_VERSION, canonicalEntry, sortReviewLog, type ReviewLogEntry } from './review-log.js';

const LEAF_PREFIX = new Uint8Array([0]);
const NODE_PREFIX = new Uint8Array([1]);

/** Root of an empty review log. */
export const EMPTY_ROOT: Hex32 = bytesToHex(sha256(utf8ToBytes(`trusttag:anchor:empty:v${ANCHOR_FORMAT_VERSION}`)));

/** Hash of one review log entry (a Merkle leaf). */
export function leafHash(entry: ReviewLogEntry): Hex32 {
  return bytesToHex(sha256(concatBytes(LEAF_PREFIX, utf8ToBytes(canonicalEntry(entry)))));
}

/** Hash of two child nodes (an inner Merkle node). */
export function nodeHash(left: Hex32, right: Hex32): Hex32 {
  return bytesToHex(sha256(concatBytes(NODE_PREFIX, hexToBytes(left), hexToBytes(right))));
}

/** Builds the next level up: pairs are hashed, a lone last node moves up unchanged. */
export function nextLevel(level: readonly Hex32[]): Hex32[] {
  const parents: Hex32[] = [];
  for (let i = 0; i < level.length; i += 2) {
    const left = level[i] as Hex32;
    const right = level[i + 1];
    parents.push(right === undefined ? left : nodeHash(left, right));
  }
  return parents;
}

/** The fingerprint of a whole review log. Order of the input doesn't matter. */
export function merkleRoot(entries: readonly ReviewLogEntry[]): Hex32 {
  if (entries.length === 0) return EMPTY_ROOT;
  let level = sortReviewLog(entries).map(leafHash);
  while (level.length > 1) level = nextLevel(level);
  return level[0] as Hex32;
}
