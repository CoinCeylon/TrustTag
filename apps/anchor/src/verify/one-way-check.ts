/**
 * Enforces the anchor's one-way architecture rule:
 * nothing in the core product may import or depend on @trusttag/anchor-core, @trusttag/anchor,
 * or apps/web/src/optional. Deleting the anchor folders must leave the core product intact.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/** One forbidden dependency found in core product code. */
export interface OneWayViolation {
  file: string;
  reason: string;
}

/** Result of scanning the repository for forbidden core -> anchor imports. */
export interface OneWayCheckResult {
  ok: boolean;
  filesScanned: number;
  violations: OneWayViolation[];
}

const CORE_ROOTS = [
  'packages/shared',
  'packages/midnight-client',
  'contracts/midnight',
  'apps/server',
  'apps/web',
];

const IGNORED_DIRS = new Set(['node_modules', 'dist', '.next', 'managed', 'coverage', '.git', 'build']);
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

const FORBIDDEN_PACKAGES = ['@trusttag/anchor-core', '@trusttag/anchor'];

const FORBIDDEN_IMPORT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: '@trusttag/anchor-core', regex: /(?:from|import|require)\s*\(?['"`]@trusttag\/anchor-core(?:\/|['"`])/ },
  { label: '@trusttag/anchor', regex: /(?:from|import|require)\s*\(?['"`]@trusttag\/anchor(?:\/|['"`])/ },
  { label: 'packages/anchor-core', regex: /(?:from|import|require)\s*\(?['"`][^'"`]*packages\/anchor-core/ },
  { label: 'apps/anchor', regex: /(?:from|import|require)\s*\(?['"`][^'"`]*apps\/anchor/ },
];

function isInsideOptionalWeb(repoRoot: string, fullPath: string): boolean {
  const rel = path.relative(repoRoot, fullPath).split(path.sep).join('/');
  return rel === 'apps/web/src/optional' || rel.startsWith('apps/web/src/optional/');
}

function collectFiles(repoRoot: string, dir: string, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    if (IGNORED_DIRS.has(entry)) continue;
    const fullPath = path.join(dir, entry);
    if (isInsideOptionalWeb(repoRoot, fullPath)) continue;
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      collectFiles(repoRoot, fullPath, out);
    } else if (stats.isFile()) {
      if (entry === 'package.json' || SOURCE_EXTENSIONS.has(path.extname(entry))) {
        out.push(fullPath);
      }
    }
  }
}

function checkPackageJson(relFile: string, content: string, violations: OneWayViolation[]): void {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(content) as Record<string, unknown>;
  } catch {
    return;
  }
  const sections = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'] as const;
  for (const section of sections) {
    const deps = parsed[section];
    if (!deps || typeof deps !== 'object') continue;
    for (const pkg of FORBIDDEN_PACKAGES) {
      if (pkg in (deps as Record<string, unknown>)) {
        violations.push({ file: relFile, reason: `Core package.json lists forbidden ${section} entry "${pkg}".` });
      }
    }
  }
}

/** Scans all core product folders under `repoRoot` and reports any forbidden dependency on the anchor. */
export function checkOneWayRule(repoRoot: string): OneWayCheckResult {
  const files: string[] = [];
  for (const root of CORE_ROOTS) {
    collectFiles(repoRoot, path.join(repoRoot, root), files);
  }

  const violations: OneWayViolation[] = [];
  for (const fullPath of files) {
    const relFile = path.relative(repoRoot, fullPath).split(path.sep).join('/');
    const content = readFileSync(fullPath, 'utf8');
    if (path.basename(fullPath) === 'package.json') {
      checkPackageJson(relFile, content, violations);
      continue;
    }
    for (const pattern of FORBIDDEN_IMPORT_PATTERNS) {
      if (pattern.regex.test(content)) {
        violations.push({ file: relFile, reason: `Core source imports forbidden anchor module (${pattern.label}).` });
      }
    }
  }

  return {
    ok: violations.length === 0,
    filesScanned: files.length,
    violations,
  };
}
