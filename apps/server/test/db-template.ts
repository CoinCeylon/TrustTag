/** Paths of the throwaway test databases (outside the repo). */
import os from "node:os";
import path from "node:path";

export const TEST_DB_DIR = path.join(os.tmpdir(), "trusttag-server-test");
export const TEMPLATE_DB = path.join(TEST_DB_DIR, "template.db");

/** SQLite URL for an absolute file path (forward slashes work on Windows too). */
export function sqliteUrl(file: string): string {
  return `file:${file.replace(/\\/g, "/")}`;
}
