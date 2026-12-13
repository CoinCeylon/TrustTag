/**
 * The checkpoint the anchor writes to Cardano as transaction metadata.
 *
 * Metadata label 7374, value:
 *   { v: 1, t: "anchor", net: <midnight network>, c: <contract address>,
 *     h: <midnight block height>, n: <review count>, r: <merkle root>, at: <ISO date> }
 *
 * Cardano limits metadata strings to 64 bytes, so every field is short. The block height lets
 * anyone re-read Midnight exactly as it was when the checkpoint was made.
 */
import { isHex32, type Hex32 } from '@trusttag/shared';
import { z } from 'zod';
import { merkleRoot } from './merkle.js';
import { ANCHOR_FORMAT_VERSION, type ReviewLogEntry } from './review-log.js';

/** Cardano transaction metadata label for anchor checkpoints (7373 is the delivery receipt). */
export const ANCHOR_METADATA_LABEL = 7374;

/** Cardano's limit for one metadata string. */
export const METADATA_MAX_STRING_BYTES = 64;

const ShortString = z
  .string()
  .min(1)
  .refine((value) => new TextEncoder().encode(value).length <= METADATA_MAX_STRING_BYTES, 'Longer than 64 bytes');

/** zod schema for a checkpoint, exactly as it appears in the metadata. */
export const CheckpointSchema = z.object({
  v: z.literal(ANCHOR_FORMAT_VERSION),
  t: z.literal('anchor'),
  net: ShortString,
  c: ShortString,
  h: z.number().int().nonnegative(),
  n: z.number().int().nonnegative(),
  r: z.string().refine(isHex32, 'Expected 64 lowercase hex characters'),
  at: z.string().datetime(),
});

/** One hourly checkpoint. */
export type Checkpoint = z.infer<typeof CheckpointSchema>;

/** What the anchor knows when it makes a checkpoint. */
export interface CheckpointInput {
  midnightNetwork: string;
  contractAddress: string;
  blockHeight: number;
  entries: readonly ReviewLogEntry[];
  at: Date;
}

/** Builds a checkpoint from the review log read at `blockHeight`. */
export function buildCheckpoint(input: CheckpointInput): Checkpoint {
  return CheckpointSchema.parse({
    v: ANCHOR_FORMAT_VERSION,
    t: 'anchor',
    net: input.midnightNetwork,
    c: input.contractAddress,
    h: input.blockHeight,
    n: input.entries.length,
    r: merkleRoot(input.entries),
    at: input.at.toISOString(),
  });
}

/** Reads a checkpoint from metadata. Returns null for anything that isn't a valid v1 checkpoint. */
export function parseCheckpoint(value: unknown): Checkpoint | null {
  const result = CheckpointSchema.safeParse(value);
  return result.success ? result.data : null;
}

/** Result of re-checking a checkpoint against the review log. */
export interface CheckpointCheck {
  ok: boolean;
  expectedRoot: Hex32;
  actualRoot: Hex32;
  expectedCount: number;
  actualCount: number;
}

/** Recomputes the fingerprint of `entries` and compares it with the checkpoint. */
export function checkCheckpoint(checkpoint: Checkpoint, entries: readonly ReviewLogEntry[]): CheckpointCheck {
  const actualRoot = merkleRoot(entries);
  return {
    ok: actualRoot === checkpoint.r && entries.length === checkpoint.n,
    expectedRoot: checkpoint.r,
    actualRoot,
    expectedCount: checkpoint.n,
    actualCount: entries.length,
  };
}
