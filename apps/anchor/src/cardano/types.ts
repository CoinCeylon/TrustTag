/**
 * Cardano checkpoint storage interface used by the optional anchor service and verifier.
 * Supports three modes: 'real' (Cardano Preprod), 'mock' (local JSON file / memory), and 'disabled'.
 */
import type { Checkpoint } from '@trusttag/anchor-core';
import type { ChainRef } from '@trusttag/shared';

/** A checkpoint together with the Cardano transaction that recorded it. */
export interface AnchoredCheckpoint {
  checkpoint: Checkpoint;
  ref: ChainRef;
  blockHeight?: number;
}

/** Public Cardano Preprod explorer link for a transaction hash. */
export function cardanoPreprodExplorerTxUrl(txId: string): string {
  return `https://preprod.cexplorer.io/tx/${txId}`;
}

/** Reads and writes anchor checkpoints on Cardano (or a local mock / disabled no-op). */
export interface CardanoAnchorStore {
  readonly mode: 'real' | 'mock' | 'disabled';

  /** Publishes one checkpoint as metadata (label 7374). Returns null when disabled. */
  publishCheckpoint(checkpoint: Checkpoint): Promise<AnchoredCheckpoint | null>;

  /** Returns checkpoints newest-first, optionally filtered to one Midnight contract address. */
  listCheckpoints(contractAddress?: string): Promise<AnchoredCheckpoint[]>;

  /** Returns the newest checkpoint (optionally for one Midnight contract), or null if none exist. */
  getLatestCheckpoint(contractAddress?: string): Promise<AnchoredCheckpoint | null>;

  /** Looks up one checkpoint by its Cardano transaction ID, or null if not found. */
  getCheckpointByTx(txId: string): Promise<AnchoredCheckpoint | null>;

  /** Builds the Preprod explorer URL for a transaction ID. */
  explorerTxUrl(txId: string): string;
}
