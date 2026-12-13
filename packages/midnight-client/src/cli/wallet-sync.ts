/**
 * `pnpm --filter @trusttag/midnight-client wallet:sync`: syncs the operator wallet and saves its
 * state to ~/.trusttag/wallet-state, so the server's next start is fast. Run it before a demo.
 * Sends no transaction and prints no secret.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pino } from "pino";
import { readOperatorConfig, startOperatorWallet } from "../real/providers.js";

const ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../.env",
);

async function main(): Promise<void> {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  const logger = pino({ name: "wallet-sync", level: "info" });
  const started = Date.now();
  const wallet = await startOperatorWallet(
    logger,
    readOperatorConfig(process.env),
  );
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  process.stdout.write(`\nWALLET READY in ${seconds} s (state saved)\n`);
  await wallet.stop();
  process.exit(0);
}

main().catch((error: unknown) => {
  process.stdout.write(
    `FAIL  ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
