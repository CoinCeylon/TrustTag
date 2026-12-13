/** Creates one empty template database from prisma/schema.prisma before all tests. */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TEMPLATE_DB, TEST_DB_DIR, sqliteUrl } from "./db-template.js";

const SCHEMA = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../prisma/schema.prisma",
);

/** Vitest global setup: push the schema into a fresh template database. */
export default function setup(): () => void {
  rmSync(TEST_DB_DIR, { recursive: true, force: true });
  mkdirSync(TEST_DB_DIR, { recursive: true });
  const prismaCli = createRequire(import.meta.url).resolve(
    "prisma/build/index.js",
  );
  const result = spawnSync(
    process.execPath,
    [prismaCli, "db", "push", "--skip-generate", `--schema=${SCHEMA}`],
    {
      env: { ...process.env, DATABASE_URL: sqliteUrl(TEMPLATE_DB) },
      encoding: "utf8",
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `prisma db push failed:\n${result.stdout}\n${result.stderr}`,
    );
  }
  return () => rmSync(TEST_DB_DIR, { recursive: true, force: true });
}
