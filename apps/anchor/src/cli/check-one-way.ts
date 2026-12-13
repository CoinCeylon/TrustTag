/**
 * CLI script enforcing the anchor's one-way rule across all core product folders.
 * Suitable for dropping directly into P4's CI pipeline.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logError, logInfo } from '../logger.js';
import { checkOneWayRule } from '../verify/one-way-check.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '..', '..', '..', '..');

const result = checkOneWayRule(REPO_ROOT);
if (result.ok) {
  logInfo(`One-way anchor rule PASSED (${result.filesScanned} core files checked, 0 violations).`);
} else {
  logError(`One-way anchor rule FAILED (${result.violations.length} violation(s)):`);
  for (const violation of result.violations) {
    logError(`  - ${violation.file}: ${violation.reason}`);
  }
  process.exitCode = 1;
}
