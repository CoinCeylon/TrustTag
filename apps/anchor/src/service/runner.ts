/**
 * Anchor checkpoint runner and hourly scheduler.
 * Reads the Midnight review log, builds a Merkle checkpoint, and publishes it to Cardano.
 */
import { buildCheckpoint, type Checkpoint } from '@trusttag/anchor-core';
import type { AnchoredCheckpoint, CardanoAnchorStore } from '../cardano/types.js';
import type { MidnightReviewReader } from '../midnight/types.js';

/** Default checkpoint interval: 1 hour (3,600,000 ms). */
export const DEFAULT_ANCHOR_INTERVAL_MS = 60 * 60 * 1000;

/** Outcome of one checkpoint cycle. */
export type RunCheckpointResult =
  | { status: 'disabled' }
  | { status: 'skipped'; reason: 'unchanged'; latest: AnchoredCheckpoint; blockHeight: number }
  | { status: 'published'; anchored: AnchoredCheckpoint };

/** Dependencies and options for one checkpoint run. */
export interface RunCheckpointOptions {
  midnight: MidnightReviewReader;
  cardano: CardanoAnchorStore;
  /** Publish even if the root and count match the latest checkpoint. */
  force?: boolean;
  /** Override wall-clock time (useful in tests). */
  now?: () => Date;
}

/** Reads Midnight, builds the review-log checkpoint, and publishes it unless unchanged or disabled. */
export async function runCheckpointOnce(options: RunCheckpointOptions): Promise<RunCheckpointResult> {
  if (options.cardano.mode === 'disabled') {
    return { status: 'disabled' };
  }

  const snapshot = await options.midnight.readSnapshot();
  const checkpoint: Checkpoint = buildCheckpoint({
    midnightNetwork: snapshot.network,
    contractAddress: snapshot.contractAddress,
    blockHeight: snapshot.blockHeight,
    entries: snapshot.entries,
    at: (options.now ?? (() => new Date()))(),
  });

  if (!options.force) {
    const latest = await options.cardano.getLatestCheckpoint(snapshot.contractAddress);
    if (latest && latest.checkpoint.r === checkpoint.r && latest.checkpoint.n === checkpoint.n) {
      return { status: 'skipped', reason: 'unchanged', latest, blockHeight: snapshot.blockHeight };
    }
  }

  const anchored = await options.cardano.publishCheckpoint(checkpoint);
  if (!anchored) {
    return { status: 'disabled' };
  }
  return { status: 'published', anchored };
}

/** Handle returned by startAnchorLoop so callers can stop the scheduler cleanly. */
export interface AnchorLoopHandle {
  /** Stops the scheduled timer and prevents further ticks. */
  stop(): void;
}

/** Options for the recurring anchor loop. */
export interface StartAnchorLoopOptions extends RunCheckpointOptions {
  intervalMs?: number;
  onResult?: (result: RunCheckpointResult) => void;
  onError?: (err: unknown) => void;
}

/** Runs one checkpoint immediately and repeats every intervalMs (default 1 hour). */
export function startAnchorLoop(options: StartAnchorLoopOptions): AnchorLoopHandle {
  const intervalMs = options.intervalMs ?? DEFAULT_ANCHOR_INTERVAL_MS;
  let stopped = false;
  let running = false;

  async function tick(): Promise<void> {
    if (stopped || running) return;
    running = true;
    try {
      const result = await runCheckpointOnce(options);
      options.onResult?.(result);
    } catch (err) {
      options.onError?.(err);
    } finally {
      running = false;
    }
  }

  void tick();
  const timer = setInterval(() => {
    void tick();
  }, intervalMs);

  return {
    stop(): void {
      stopped = true;
      clearInterval(timer);
    },
  };
}
