import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkOneWayRule } from '../src/index.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '..', '..', '..');

describe('checkOneWayRule', () => {
  it('passes on the real TrustTag repository', () => {
    const result = checkOneWayRule(REPO_ROOT);
    expect(result.ok).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.filesScanned).toBeGreaterThan(0);
  });

  it('catches forbidden imports and package.json deps in core folders, while allowing apps/web/src/optional', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'trusttag-one-way-'));
    try {
      mkdirSync(path.join(root, 'apps/server/src'), { recursive: true });
      mkdirSync(path.join(root, 'apps/web/src/optional'), { recursive: true });
      mkdirSync(path.join(root, 'packages/shared'), { recursive: true });

      // Allowed: apps/web/src/optional may import @trusttag/anchor-core
      writeFileSync(
        path.join(root, 'apps/web/src/optional/badge.ts'),
        `import { merkleRoot } from '@trusttag/anchor-core';\nexport const x = merkleRoot;\n`,
      );

      // Forbidden: core server importing @trusttag/anchor
      writeFileSync(
        path.join(root, 'apps/server/src/bad.ts'),
        `import { runCheckpointOnce } from '@trusttag/anchor';\nexport const y = runCheckpointOnce;\n`,
      );

      // Forbidden: shared package depending on @trusttag/anchor-core
      writeFileSync(
        path.join(root, 'packages/shared/package.json'),
        JSON.stringify({ name: '@trusttag/shared', dependencies: { '@trusttag/anchor-core': 'workspace:*' } }),
      );

      const result = checkOneWayRule(root);
      expect(result.ok).toBe(false);
      expect(result.violations).toHaveLength(2);
      expect(result.violations.some((v) => v.file === 'apps/server/src/bad.ts')).toBe(true);
      expect(result.violations.some((v) => v.file === 'packages/shared/package.json')).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
