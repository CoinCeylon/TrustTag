import { describe, expect, it } from 'vitest';
import { ANCHOR_METADATA_LABEL, buildCheckpoint, checkCheckpoint, merkleRoot, parseCheckpoint } from '../src/index.js';
import { entry, LOG } from './fixtures.js';

const ADDRESS = 'd56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd';
const input = {
  midnightNetwork: 'preview',
  contractAddress: ADDRESS,
  blockHeight: 1234,
  entries: LOG,
  at: new Date('2026-12-13T08:00:00.000Z'),
};

describe('checkpoint', () => {
  it('uses label 7374', () => {
    expect(ANCHOR_METADATA_LABEL).toBe(7374);
  });

  it('builds the metadata object', () => {
    expect(buildCheckpoint(input)).toEqual({
      v: 1,
      t: 'anchor',
      net: 'preview',
      c: ADDRESS,
      h: 1234,
      n: 3,
      r: merkleRoot(LOG),
      at: '2026-12-13T08:00:00.000Z',
    });
  });

  it('refuses strings over 64 bytes', () => {
    expect(() => buildCheckpoint({ ...input, contractAddress: `${ADDRESS}00` })).toThrow();
  });

  it('parses valid metadata and rejects anything else', () => {
    const checkpoint = buildCheckpoint(input);
    expect(parseCheckpoint(JSON.parse(JSON.stringify(checkpoint)))).toEqual(checkpoint);
    expect(parseCheckpoint({ ...checkpoint, v: 2 })).toBeNull();
    expect(parseCheckpoint({ ...checkpoint, r: 'nope' })).toBeNull();
    expect(parseCheckpoint('hello')).toBeNull();
  });

  it('matches the same log and catches a changed one', () => {
    const checkpoint = buildCheckpoint(input);
    expect(checkCheckpoint(checkpoint, [...LOG].reverse()).ok).toBe(true);
    const tampered = checkCheckpoint(checkpoint, [...LOG.slice(1), entry('c', 1, 'Good, a bit late')]);
    expect(tampered.ok).toBe(false);
    expect(tampered.actualCount).toBe(3);
    expect(checkCheckpoint(checkpoint, LOG.slice(1)).ok).toBe(false);
  });
});
