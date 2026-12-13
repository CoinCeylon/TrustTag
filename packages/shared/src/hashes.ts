/**
 * Hash and ID helpers. See docs/INTERFACES.md §1 and §3.
 * Nobody re-implements these. Commitment and nullifier hashes live in @trusttag/midnight-client.
 */
import { sha256 } from "@noble/hashes/sha2";
import { bytesToHex, randomBytes, utf8ToBytes } from "@noble/hashes/utils";

/** 64 lowercase hex characters (32 bytes), no 0x prefix. */
export type Hex32 = string;

const HEX32_PATTERN = /^[0-9a-f]{64}$/;

/** True if the value is exactly 64 lowercase hex characters. */
export function isHex32(value: string): value is Hex32 {
  return HEX32_PATTERN.test(value);
}

function sha256Hex(text: string): Hex32 {
  return bytesToHex(sha256(utf8ToBytes(text)));
}

/** Creates a new random review pass secret (32 bytes). Works in Node and the browser. */
export function newReviewPassSecret(): Hex32 {
  return bytesToHex(randomBytes(32));
}

/** The seller's ID on both chains: sha256(slug). */
export function sellerKeyFromSlug(slug: string): Hex32 {
  return sha256Hex(slug);
}

/** Order fingerprint for the Cardano delivery receipt: sha256(orderId|sellerSlug). */
export function hashOrder(orderId: string, sellerSlug: string): Hex32 {
  return sha256Hex(`${orderId}|${sellerSlug}`);
}

/** Review fingerprint stored on both chains: sha256(sellerSlug|rating|trimmed text). */
export function hashReview(input: {
  sellerSlug: string;
  rating: number;
  text: string;
}): Hex32 {
  return sha256Hex(`${input.sellerSlug}|${input.rating}|${input.text.trim()}`);
}

/** Builds the buyer's review link. The secret goes after '#', so browsers never send it to a server. */
export function buildReviewLink(
  webBaseUrl: string,
  sellerSlug: string,
  secret: Hex32,
): string {
  const base = webBaseUrl.replace(/\/+$/, "");
  return `${base}/r/${encodeURIComponent(sellerSlug)}#pass=${secret}`;
}

/** Reads the seller slug and secret from a review link. Returns null if the link is not valid. */
export function parseReviewLink(
  url: string,
): { sellerSlug: string; secret: Hex32 } | null {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^\/r\/([^/]+)\/?$/);
    const secret = new URLSearchParams(parsed.hash.replace(/^#/, "")).get(
      "pass",
    );
    if (!match?.[1] || !secret || !isHex32(secret)) return null;
    return { sellerSlug: decodeURIComponent(match[1]), secret };
  } catch {
    return null;
  }
}

/** Converts an average rating to the integer stored on chain: 4.67 -> 467. */
export function toRatingX100(average: number): number {
  return Math.round(average * 100);
}
