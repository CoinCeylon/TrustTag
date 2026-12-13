import { describe, expect, it } from 'vitest';
import {
  EMPTY_ROOT,
  inclusionProof,
  leafHash,
  merkleRoot,
  nodeHash,
  rootFromProof,
  verifyInclusion,
} from '../src/index.js';
import { entry, LOG } from './fixtures.js';

describe('merkle root', () => {
  it('has a fixed empty root', () => {
    expect(merkleRoot([])).toBe(EMPTY_ROOT);
  });

  it('is the leaf hash for one entry', () => {
    const one = entry('a', 5, 'Lovely saree!');
    expect(merkleRoot([one])).toBe(leafHash(one));
  });

  it('pairs leaves and carries an odd one up', () => {
    const [c, a, b] = LOG.map(leafHash) as [string, string, string];
    expect(merkleRoot(LOG)).toBe(nodeHash(nodeHash(a, b), c));
  });

  it('does not depend on input order', () => {
    expect(merkleRoot([...LOG].reverse())).toBe(merkleRoot(LOG));
  });

  it('changes when any field of any review changes', () => {
    const root = merkleRoot(LOG);
    const changed = LOG.map((e, i) => (i === 1 ? { ...e, rating: 1 } : e));
    expect(merkleRoot(changed)).not.toBe(root);
    expect(merkleRoot(LOG.slice(0, 2))).not.toBe(root);
  });

  it('matches the pinned test vectors', () => {
    expect(EMPTY_ROOT).toBe('309c6a14eeb8150c92c6216943974b578aecbdcddb893712db87402bee160e23');
    expect(merkleRoot(LOG)).toBe('05b2b715fe392b67bf891f824fcfa7c5c8b8c34d32032caed23cfe30697e7cfb');
  });
});

describe('inclusion proofs', () => {
  const many = 'abcdef0123456'.split('').map((d, i) => entry(d, (i % 5) + 1, `review ${i}`));
  const root = merkleRoot(many);

  it('proves every entry of an odd-sized log', () => {
    for (const e of many) {
      const proof = inclusionProof(many, e.nullifier);
      expect(proof).not.toBeNull();
      expect(rootFromProof(proof!)).toBe(root);
      expect(verifyInclusion(e, proof!, root)).toBe(true);
    }
  });

  it('returns null for an unknown review', () => {
    expect(inclusionProof(many, '9'.repeat(64))).toBeNull();
  });

  it('rejects a tampered entry or wrong root', () => {
    const e = many[3]!;
    const proof = inclusionProof(many, e.nullifier)!;
    expect(verifyInclusion({ ...e, rating: e.rating === 5 ? 4 : 5 }, proof, root)).toBe(false);
    expect(verifyInclusion(e, proof, EMPTY_ROOT)).toBe(false);
  });
});
