'use client';

/**
 * Optional per-review "Anchored on Cardano" badge.
 * Verifies the review's Merkle inclusion proof locally in the browser via @trusttag/anchor-core
 * before showing the tag. Renders nothing when the anchor switch is off.
 */
import { useEffect, useState } from 'react';
import type { ReviewLogEntry } from '@trusttag/anchor-core';
import {
  fetchAndVerifyReviewAnchor,
  type BrowserReviewAnchorResult,
} from './anchor-client.js';
import { isAnchorEnabled, type PublicAnchorEnv } from './anchor-config.js';

/** Props for <AnchoredReviewTag />. */
export interface AnchoredReviewTagProps {
  /** Public review record from Midnight (sellerKey, nullifier, reviewHash, rating). */
  entry: ReviewLogEntry;
  /** Optional override env (defaults to Next.js NEXT_PUBLIC_* env vars). */
  env?: PublicAnchorEnv;
}

/** Compact green badge shown next to a review once its Cardano inclusion proof verifies in the browser. */
export function AnchoredReviewTag({ entry, env }: AnchoredReviewTagProps) {
  const enabled = isAnchorEnabled(env);
  const [result, setResult] = useState<BrowserReviewAnchorResult | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function load(): Promise<void> {
      const verified = await fetchAndVerifyReviewAnchor(entry, { env });
      if (active) setResult(verified);
    }
    void load();
    return () => {
      active = false;
    };
  }, [enabled, env, entry.sellerKey, entry.nullifier, entry.reviewHash, entry.rating]);

  if (!enabled || !result?.verifiedInBrowser || !result.latest) return null;

  const { ref } = result.latest;
  const label = `Anchored on Cardano${ref.mock ? ' (demo)' : ''}`;

  if (ref.explorerUrl) {
    return (
      <a
        href={ref.explorerUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-[#2E7D32] ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100"
      >
        <span aria-hidden="true">✓</span>
        <span>{label}</span>
      </a>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-[#2E7D32] ring-1 ring-inset ring-emerald-200">
      <span aria-hidden="true">✓</span>
      <span>{label}</span>
    </span>
  );
}
