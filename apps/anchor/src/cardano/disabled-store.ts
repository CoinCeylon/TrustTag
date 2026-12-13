/**
 * Disabled Cardano store used when ENABLE_ANCHOR=false.
 * Every write is a no-op returning null and every read returns empty, so callers never need mode checks.
 */
import type { Checkpoint } from '@trusttag/anchor-core';
import {
  cardanoPreprodExplorerTxUrl,
  type AnchoredCheckpoint,
  type CardanoAnchorStore,
} from './types.js';

/** Creates a no-op CardanoAnchorStore for when the anchor switch is off. */
export function createDisabledCardanoStore(): CardanoAnchorStore {
  return {
    mode: 'disabled',
    async publishCheckpoint(_checkpoint: Checkpoint): Promise<AnchoredCheckpoint | null> {
      return null;
    },
    async listCheckpoints(): Promise<AnchoredCheckpoint[]> {
      return [];
    },
    async getLatestCheckpoint(): Promise<AnchoredCheckpoint | null> {
      return null;
    },
    async getCheckpointByTx(): Promise<AnchoredCheckpoint | null> {
      return null;
    },
    explorerTxUrl: cardanoPreprodExplorerTxUrl,
  };
}
