/**
 * Offline mock Cardano store (in-memory or backed by a local JSON file).
 * Produces mock ChainRefs (txId: "mock-ca-<n>", mock: true) with identical semantics to real Cardano.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CheckpointSchema, type Checkpoint } from '@trusttag/anchor-core';
import { ChainRef, TrustTagError } from '@trusttag/shared';
import { z } from 'zod';
import {
  cardanoPreprodExplorerTxUrl,
  type AnchoredCheckpoint,
  type CardanoAnchorStore,
} from './types.js';

const StoredRecordSchema = z.object({
  checkpoint: CheckpointSchema,
  ref: ChainRef,
  blockHeight: z.number().int().nonnegative().optional(),
});

const MockStoreFileSchema = z.object({
  nextId: z.number().int().positive(),
  records: z.array(StoredRecordSchema),
});

/** Options for the mock Cardano store. */
export interface MockCardanoStoreOptions {
  /** If set, checkpoints persist across processes in this JSON file. */
  filePath?: string;
}

/** Local mock CardanoAnchorStore that stores checkpoints in memory or a JSON file. */
export class MockCardanoAnchorStore implements CardanoAnchorStore {
  readonly mode = 'mock' as const;
  private readonly filePath: string | undefined;
  private nextId = 1;
  private records: AnchoredCheckpoint[] = [];

  constructor(options: MockCardanoStoreOptions = {}) {
    this.filePath = options.filePath;
    if (this.filePath && existsSync(this.filePath)) {
      this.reload();
    }
  }

  /** Records a checkpoint locally and returns a mock ChainRef. */
  async publishCheckpoint(checkpoint: Checkpoint): Promise<AnchoredCheckpoint> {
    if (this.filePath && existsSync(this.filePath)) {
      this.reload();
    }
    const valid = CheckpointSchema.parse(checkpoint);
    const id = this.nextId;
    this.nextId += 1;
    const record: AnchoredCheckpoint = {
      checkpoint: valid,
      ref: {
        chain: 'cardano',
        txId: `mock-ca-${id}`,
        explorerUrl: null,
        mock: true,
      },
      blockHeight: 1000 + id,
    };
    this.records.push(record);
    this.save();
    return { ...record, checkpoint: { ...record.checkpoint }, ref: { ...record.ref } };
  }

  /** Lists recorded checkpoints newest-first, optionally filtered by Midnight contract address. */
  async listCheckpoints(contractAddress?: string): Promise<AnchoredCheckpoint[]> {
    if (this.filePath && existsSync(this.filePath)) {
      this.reload();
    }
    const filtered = contractAddress
      ? this.records.filter((record) => record.checkpoint.c === contractAddress)
      : this.records;
    return [...filtered]
      .reverse()
      .map((record) => ({ ...record, checkpoint: { ...record.checkpoint }, ref: { ...record.ref } }));
  }

  /** Returns the latest recorded checkpoint, or null if none exist. */
  async getLatestCheckpoint(contractAddress?: string): Promise<AnchoredCheckpoint | null> {
    const items = await this.listCheckpoints(contractAddress);
    return items[0] ?? null;
  }

  /** Finds a recorded checkpoint by its mock transaction ID. */
  async getCheckpointByTx(txId: string): Promise<AnchoredCheckpoint | null> {
    if (this.filePath && existsSync(this.filePath)) {
      this.reload();
    }
    const found = this.records.find((record) => record.ref.txId === txId);
    return found ? { ...found, checkpoint: { ...found.checkpoint }, ref: { ...found.ref } } : null;
  }

  /** Builds the Preprod explorer URL for a transaction ID. */
  explorerTxUrl(txId: string): string {
    return cardanoPreprodExplorerTxUrl(txId);
  }

  private reload(): void {
    if (!this.filePath) return;
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.filePath, 'utf8')) as unknown;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Could not read mock Cardano store ${this.filePath}: ${message}`);
    }
    const parsed = MockStoreFileSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('VALIDATION_FAILED', `Invalid mock Cardano store file: ${parsed.error.message}`);
    }
    this.nextId = parsed.data.nextId;
    this.records = parsed.data.records;
  }

  private save(): void {
    if (!this.filePath) return;
    mkdirSync(path.dirname(this.filePath), { recursive: true });
    writeFileSync(
      this.filePath,
      JSON.stringify({ nextId: this.nextId, records: this.records }, null, 2) + '\n',
      'utf8',
    );
  }
}
