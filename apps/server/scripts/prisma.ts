/**
 * Runs the Prisma CLI with the repo-root .env loaded and DATABASE_URL defaulted, because
 * Prisma only looks for .env next to this package. Usage: tsx scripts/prisma.ts db push
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { parseEnv } from "../src/env.js";
import { loadRootEnv } from "../src/load-env.js";

loadRootEnv();
const { DATABASE_URL } = parseEnv(process.env);
const prismaCli = createRequire(import.meta.url).resolve(
  "prisma/build/index.js",
);
const result = spawnSync(
  process.execPath,
  [prismaCli, ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL },
  },
);
process.exit(result.status ?? 1);
