/**
 * `pnpm --filter @trusttag/midnight-client check:preview`: checks this machine's real-Midnight
 * setup (proof server, contract on the indexer, operator seed, proving keys). Read-only, sends no
 * transaction, and never prints a secret.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readRealReaderConfig } from "../real/config.js";
import { isOperatorSeed } from "../real/operator-key-check.js";
import { contractAssetsDir } from "../real/providers.js";
import { createRealMidnightReader } from "../real/reader.js";

const ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../.env",
);
const EXPECTED_PROOF_SERVER = "9.0.2";

type Check = () => Promise<string>;

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

async function proofServer(): Promise<string> {
  const url = process.env.PROOF_SERVER_URL?.trim() || "http://localhost:6300";
  let version: string;
  try {
    version = (await (await fetch(`${url}/version`)).text()).trim();
  } catch {
    throw new Error(`no proof server at ${url}: run pnpm proof-server`);
  }
  if (version !== EXPECTED_PROOF_SERVER) {
    throw new Error(
      `proof server is ${version}, expected ${EXPECTED_PROOF_SERVER}`,
    );
  }
  return `proof server ${version} at ${url}`;
}

async function contractAndSeed(): Promise<string> {
  const config = readRealReaderConfig(process.env);
  const state = await createRealMidnightReader(config).latestLedger();
  const found = `contract found on ${config.network} (${state.sellers.size} sellers, ${state.reviews.size} reviews)`;
  const seed = process.env.MIDNIGHT_OPERATOR_SEED?.trim().toLowerCase();
  if (!seed) throw new Error(`${found}; MIDNIGHT_OPERATOR_SEED is not set`);
  if (!(await isOperatorSeed(seed, state.operatorKeyHash))) {
    throw new Error(
      `${found}; MIDNIGHT_OPERATOR_SEED is NOT this contract's operator key`,
    );
  }
  return `${found}; MIDNIGHT_OPERATOR_SEED is the operator key`;
}

async function provingKeys(): Promise<string> {
  const keys = path.join(contractAssetsDir(), "keys");
  if (!existsSync(keys)) {
    throw new Error(
      "proving keys missing: run pnpm --filter @trusttag/midnight-contract compile",
    );
  }
  return `proving keys in ${keys}`;
}

async function main(): Promise<void> {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  else say(`(no .env at ${ROOT_ENV}; using the current environment)`);
  let failed = 0;
  const checks: Check[] = [proofServer, contractAndSeed, provingKeys];
  for (const check of checks) {
    try {
      say(`OK    ${await check()}`);
    } catch (error) {
      failed += 1;
      say(`FAIL  ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  say(failed ? `\n${failed} check(s) failed.` : "\nReady for real Midnight.");
  process.exitCode = failed ? 1 : 0;
}

await main();
