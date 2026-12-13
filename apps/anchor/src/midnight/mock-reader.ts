/**
 * In-memory (and optional JSON file-backed) mock MidnightReviewReader.
 * Supports historical block heights so the anchor and verifier can run completely offline.
 */
import { readFileSync } from 'node:fs';
import { sha256 } from '@noble/hashes/sha2';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { ReviewLogEntrySchema, sortReviewLog, type ReviewLogEntry } from '@trusttag/anchor-core';
import { TrustTagError, type Hex32, type MidnightSellerState } from '@trusttag/shared';
import { z } from 'zod';
import { DEFAULT_MIDNIGHT_CONTRACT_ADDRESS } from './indexer-reader.js';
import {
  EMPTY_SELLER_STATE,
  type MidnightReviewReader,
  type MidnightSnapshot,
  type ReadSnapshotOptions,
} from './types.js';

/** Initial data used to seed a mock Midnight reader. */
export interface MockMidnightSeed {
  network?: string;
  contractAddress?: string;
  blockHeight?: number;
  sellers?: Record<Hex32, MidnightSellerState>;
  entries?: ReviewLogEntry[];
}

const SellerStateSchema = z.object({
  registered: z.boolean(),
  deliveryCount: z.number().int().nonnegative(),
  reviewCount: z.number().int().nonnegative(),
  ratingSum: z.number().int().nonnegative(),
});

const MockLedgerFileSchema = z.object({
  network: z.string().optional(),
  contractAddress: z.string().optional(),
  blockHeight: z.number().int().nonnegative().optional(),
  sellers: z.record(z.string(), SellerStateSchema).optional(),
  entries: z.array(ReviewLogEntrySchema).optional(),
});

function mockBlockHash(height: number, reviewCount: number): Hex32 {
  return bytesToHex(sha256(utf8ToBytes(`trusttag:mock-block:${height}:${reviewCount}`)));
}

function cloneSellers(sellers: Record<Hex32, MidnightSellerState>): Record<Hex32, MidnightSellerState> {
  const copy: Record<Hex32, MidnightSellerState> = {};
  for (const [key, state] of Object.entries(sellers)) {
    copy[key] = { ...state };
  }
  return copy;
}

/** Mutable mock Midnight reader that records a snapshot at each block height. */
export class MockMidnightReader implements MidnightReviewReader {
  readonly mode = 'mock' as const;
  private readonly network: string;
  private readonly contractAddress: string;
  private height: number;
  private sellers: Record<Hex32, MidnightSellerState>;
  private entries: ReviewLogEntry[];
  private readonly history = new Map<number, MidnightSnapshot>();

  constructor(seed: MockMidnightSeed = {}) {
    this.network = seed.network ?? 'mock';
    this.contractAddress = seed.contractAddress ?? DEFAULT_MIDNIGHT_CONTRACT_ADDRESS;
    this.height = seed.blockHeight ?? 1;
    this.sellers = cloneSellers(seed.sellers ?? {});
    this.entries = sortReviewLog(seed.entries ?? []);
    this.recordSnapshot();
  }

  /** Loads a mock Midnight reader from a JSON file on disk. */
  static fromFile(filePath: string): MockMidnightReader {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Could not read mock Midnight ledger at ${filePath}: ${message}`);
    }
    const parsed = MockLedgerFileSchema.safeParse(raw);
    if (!parsed.success) {
      throw new TrustTagError('VALIDATION_FAILED', `Invalid mock Midnight ledger file: ${parsed.error.message}`);
    }
    return new MockMidnightReader(parsed.data);
  }

  /** Registers a seller and advances the mock block height by one. */
  registerSeller(sellerKey: Hex32): number {
    if (!this.sellers[sellerKey]) {
      this.sellers[sellerKey] = { registered: true, deliveryCount: 0, reviewCount: 0, ratingSum: 0 };
    }
    this.height += 1;
    this.recordSnapshot();
    return this.height;
  }

  /** Increments a seller's delivery count and advances the mock block height by one. */
  addDelivery(sellerKey: Hex32): number {
    const current = this.sellers[sellerKey] ?? { registered: true, deliveryCount: 0, reviewCount: 0, ratingSum: 0 };
    this.sellers[sellerKey] = { ...current, registered: true, deliveryCount: current.deliveryCount + 1 };
    this.height += 1;
    this.recordSnapshot();
    return this.height;
  }

  /** Appends a verified review, updates seller counters, and advances the mock block height by one. */
  addReview(entry: ReviewLogEntry): number {
    const valid = ReviewLogEntrySchema.parse(entry);
    if (this.entries.some((existing) => existing.nullifier === valid.nullifier)) {
      throw new TrustTagError('PASS_ALREADY_USED', `Nullifier already used: ${valid.nullifier}`);
    }
    const current = this.sellers[valid.sellerKey] ?? {
      registered: true,
      deliveryCount: 0,
      reviewCount: 0,
      ratingSum: 0,
    };
    this.sellers[valid.sellerKey] = {
      ...current,
      registered: true,
      reviewCount: current.reviewCount + 1,
      ratingSum: current.ratingSum + valid.rating,
    };
    this.entries = sortReviewLog([...this.entries, valid]);
    this.height += 1;
    this.recordSnapshot();
    return this.height;
  }

  /** Reads the mock snapshot at the latest height, or at an exact past height. */
  async readSnapshot(options?: ReadSnapshotOptions): Promise<MidnightSnapshot> {
    const targetHeight = options?.blockHeight ?? this.height;
    const snapshot = this.history.get(targetHeight);
    if (!snapshot) {
      throw new TrustTagError('CHAIN_UNAVAILABLE', `Mock Midnight block height ${targetHeight} was not found.`);
    }
    return {
      ...snapshot,
      entries: snapshot.entries.map((entry) => ({ ...entry })),
      sellers: cloneSellers(snapshot.sellers),
    };
  }

  /** Reads one seller's public counters from the mock ledger. */
  async getSellerState(sellerKey: Hex32, options?: ReadSnapshotOptions): Promise<MidnightSellerState> {
    const snapshot = await this.readSnapshot(options);
    return snapshot.sellers[sellerKey] ?? { ...EMPTY_SELLER_STATE };
  }

  /** Reads the sorted review log from the mock ledger. */
  async readReviewLog(options?: ReadSnapshotOptions): Promise<ReviewLogEntry[]> {
    const snapshot = await this.readSnapshot(options);
    return snapshot.entries;
  }

  private recordSnapshot(): void {
    this.history.set(this.height, {
      network: this.network,
      contractAddress: this.contractAddress,
      blockHeight: this.height,
      blockHash: mockBlockHash(this.height, this.entries.length),
      entries: this.entries.map((entry) => ({ ...entry })),
      sellers: cloneSellers(this.sellers),
    });
  }
}
