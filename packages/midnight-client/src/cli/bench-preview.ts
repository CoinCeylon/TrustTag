/**
 * `pnpm --filter @trusttag/midnight-client bench:preview [runs]`: measures real review times on
 * Midnight Preview. Each run adds one delivery and posts one review for the test seller
 * "p2-bench" (never the demo seller), then prints the median review time and median proof time.
 * Sends 2 transactions per run (costs DUST). Never prints a review secret.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { pino } from "pino";
import {
  hashReview,
  newReviewPassSecret,
  sellerKeyFromSlug,
} from "@trusttag/shared";
import { createRealMidnightClient } from "../real/operator-client.js";
import { readOperatorConfig } from "../real/providers.js";
import { createRealMidnightReader } from "../real/reader.js";

const ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../.env",
);
const SLUG = "p2-bench";

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Middle value of a list (mean of the two middle values for an even count). */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

async function main(): Promise<void> {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  const runs = Number(process.argv[2] ?? 5);
  const config = readOperatorConfig(process.env);

  // Collect proofMs from the provider's log lines; print everything else as usual.
  const proofs: number[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      for (const line of chunk.toString().split("\n").filter(Boolean)) {
        const entry = JSON.parse(line) as { proofMs?: number; msg?: string };
        if (typeof entry.proofMs === "number") proofs.push(entry.proofMs);
        else if (entry.msg) say(`      ${entry.msg}`);
      }
      done();
    },
  });
  const logger = pino({ name: "bench", level: "info" }, sink);
  const midnight = createRealMidnightClient({
    reader: createRealMidnightReader(config),
    connect: async () => {
      const { connectContractCalls } =
        await import("../real/contract-calls.js");
      return connectContractCalls(config, logger);
    },
    logError: (message) => say(`ERROR ${message}`),
  });

  const sellerKey = sellerKeyFromSlug(SLUG);
  await midnight.registerSeller(sellerKey);
  say(`seller ${SLUG} registered; ${runs} runs`);

  const reviewMs: number[] = [];
  const reviewProofMs: number[] = [];
  for (let run = 1; run <= runs; run += 1) {
    const secret = newReviewPassSecret();
    await midnight.addCommitment(
      sellerKey,
      midnight.computeCommitment(secret, sellerKey),
    );
    const before = proofs.length;
    const started = Date.now();
    const result = await midnight.submitReviewServerSide({
      sellerKey,
      secret,
      rating: 5,
      reviewHash: hashReview({
        sellerSlug: SLUG,
        rating: 5,
        text: `Bench ${run}`,
      }),
    });
    const ms = Date.now() - started;
    const proofMs = proofs.slice(before).reduce((a, b) => a + b, 0);
    if (result.status !== "accepted")
      throw new Error(`run ${run}: ${result.status}`);
    reviewMs.push(ms);
    reviewProofMs.push(proofMs);
    say(
      `run ${run}: review ${(ms / 1000).toFixed(1)} s, of which proving ${(proofMs / 1000).toFixed(1)} s`,
    );
  }
  say(
    `\nMEDIAN of ${runs}: review ${(median(reviewMs) / 1000).toFixed(1)} s, proving ${(median(reviewProofMs) / 1000).toFixed(1)} s`,
  );
  process.exit(0);
}

main().catch((error: unknown) => {
  say(`FAIL  ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
