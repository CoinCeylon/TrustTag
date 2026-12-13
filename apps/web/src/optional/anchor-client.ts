/**
 * Browser client for the optional Cardano anchor UI.
 * Fetches the latest checkpoint and single-review Merkle inclusion proofs,
 * and re-verifies every proof locally in the browser via @trusttag/anchor-core.
 */
import {
  parseCheckpoint,
  verifyInclusion,
  type Checkpoint,
  type InclusionProof,
  type ReviewLogEntry,
} from '@trusttag/anchor-core';
import { ChainRef, type Hex32 } from '@trusttag/shared';
import { getAnchorApiUrl, isAnchorEnabled, type PublicAnchorEnv } from './anchor-config.js';

/** Validated Cardano checkpoint plus its transaction reference. */
export interface LatestAnchorCheckpoint {
  checkpoint: Checkpoint;
  ref: ChainRef;
}

/** Browser-verified inclusion result for a single review. */
export interface BrowserReviewAnchorResult {
  anchored: boolean;
  verifiedInBrowser: boolean;
  latest: LatestAnchorCheckpoint | null;
}

/** Options shared by anchor browser client helpers. */
export interface AnchorClientOptions {
  env?: PublicAnchorEnv;
  fetchFn?: typeof fetch;
}

function parseAnchoredRecord(raw: unknown): LatestAnchorCheckpoint | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { checkpoint?: unknown; ref?: unknown };
  const checkpoint = parseCheckpoint(candidate.checkpoint);
  const ref = ChainRef.safeParse(candidate.ref);
  if (!checkpoint || !ref.success) return null;
  return { checkpoint, ref: ref.data };
}

function isInclusionProof(raw: unknown): raw is InclusionProof {
  if (!raw || typeof raw !== 'object') return false;
  const candidate = raw as { leaf?: unknown; steps?: unknown };
  if (typeof candidate.leaf !== 'string' || !Array.isArray(candidate.steps)) return false;
  return candidate.steps.every(
    (step) =>
      step &&
      typeof step === 'object' &&
      typeof (step as { sibling?: unknown }).sibling === 'string' &&
      ((step as { side?: unknown }).side === 'left' || (step as { side?: unknown }).side === 'right'),
  );
}

/** Fetches and validates the latest Cardano checkpoint, or returns null when disabled/unavailable. */
export async function fetchLatestAnchorCheckpoint(
  options: AnchorClientOptions = {},
): Promise<LatestAnchorCheckpoint | null> {
  if (!isAnchorEnabled(options.env)) return null;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const baseUrl = getAnchorApiUrl(options.env);

  try {
    const response = await fetchFn(`${baseUrl}/checkpoints/latest`);
    if (!response.ok) return null;
    const payload = (await response.json()) as { latest?: unknown };
    return parseAnchoredRecord(payload.latest);
  } catch {
    return null;
  }
}

/**
 * Fetches the inclusion proof for one review from the anchor API and verifies it locally
 * in the browser against the checkpoint's Merkle root using @trusttag/anchor-core.
 */
export async function fetchAndVerifyReviewAnchor(
  entry: ReviewLogEntry,
  options: AnchorClientOptions = {},
): Promise<BrowserReviewAnchorResult> {
  if (!isAnchorEnabled(options.env)) {
    return { anchored: false, verifiedInBrowser: false, latest: null };
  }
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const baseUrl = getAnchorApiUrl(options.env);

  try {
    const response = await fetchFn(`${baseUrl}/proof/${encodeURIComponent(entry.nullifier as Hex32)}`);
    if (!response.ok) {
      return { anchored: false, verifiedInBrowser: false, latest: null };
    }
    const payload = (await response.json()) as { anchored?: unknown; latest?: unknown; proof?: unknown };
    const latest = parseAnchoredRecord(payload.latest);
    if (!latest || payload.anchored !== true || !isInclusionProof(payload.proof)) {
      return { anchored: false, verifiedInBrowser: false, latest };
    }
    const verifiedInBrowser = verifyInclusion(entry, payload.proof, latest.checkpoint.r);
    return {
      anchored: verifiedInBrowser,
      verifiedInBrowser,
      latest,
    };
  } catch {
    return { anchored: false, verifiedInBrowser: false, latest: null };
  }
}
