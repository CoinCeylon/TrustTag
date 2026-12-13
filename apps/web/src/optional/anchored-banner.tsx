'use client';

/**
 * Optional trust-page banner showing the latest Cardano checkpoint.
 * Renders nothing when NEXT_PUBLIC_ENABLE_ANCHOR is off or no checkpoint is available.
 */
import { useEffect, useState } from 'react';
import {
  fetchLatestAnchorCheckpoint,
  type LatestAnchorCheckpoint,
} from './anchor-client.js';
import { isAnchorEnabled, type PublicAnchorEnv } from './anchor-config.js';

/** Props for <AnchoredBanner />. */
export interface AnchoredBannerProps {
  /** Optional override env (defaults to Next.js NEXT_PUBLIC_* env vars). */
  env?: PublicAnchorEnv;
}

/** Displays the latest Cardano witness checkpoint on the trust page when the anchor switch is on. */
export function AnchoredBanner({ env }: AnchoredBannerProps) {
  const enabled = isAnchorEnabled(env);
  const [latest, setLatest] = useState<LatestAnchorCheckpoint | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function load(): Promise<void> {
      const result = await fetchLatestAnchorCheckpoint({ env });
      if (active) setLatest(result);
    }
    void load();
    return () => {
      active = false;
    };
  }, [enabled, env]);

  if (!enabled || !latest) return null;

  const { checkpoint, ref } = latest;
  const timestamp = new Date(checkpoint.at).toLocaleString();

  return (
    <aside
      aria-label="Anchored on Cardano"
      className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-[#1A1A1A] shadow-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <div className="flex items-center gap-1.5 font-medium text-[#2E7D32]">
          <span aria-hidden="true">✓</span>
          <span>Anchored on Cardano{ref.mock ? ' (demo)' : ''}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600">
          Checkpoint of {checkpoint.n} verified {checkpoint.n === 1 ? 'review' : 'reviews'} at block #{checkpoint.h} ·{' '}
          {timestamp}
        </p>
      </div>

      {ref.explorerUrl ? (
        <a
          href={ref.explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center rounded-xl border border-[#1F4E79]/20 bg-white px-3 py-1.5 text-xs font-medium text-[#1F4E79] transition hover:bg-[#F7F9FC]"
        >
          View Cardano witness →
        </a>
      ) : null}
    </aside>
  );
}
