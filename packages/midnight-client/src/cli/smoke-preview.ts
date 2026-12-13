/**
 * `pnpm --filter @trusttag/midnight-client smoke:preview`: the whole review flow on real Midnight
 * with the real client: register a test seller, add a delivery, post a review, try the same pass
 * again (must be already_used), read it back. Uses the seller "p2-smoke-test", never the demo
 * seller. Sends real transactions paid by the operator wallet. Never prints the review secret.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  hashReview,
  newReviewPassSecret,
  sellerKeyFromSlug,
} from "@trusttag/shared";
import { createMidnightClient } from "../index.js";

const ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../.env",
);
const SLUG = "p2-smoke-test";

function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Runs one step and prints how long it took. */
async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  const started = Date.now();
  say(`…     ${name}`);
  const result = await run();
  say(`done  ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  return result;
}

async function main(): Promise<void> {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  const midnight = createMidnightClient(process.env);
  if (midnight.mode !== "real")
    throw new Error("Set USE_MOCK_MIDNIGHT=false in .env");
  const sellerKey = sellerKeyFromSlug(SLUG);
  const secret = newReviewPassSecret();
  const text = `Smoke test ${new Date().toISOString()}`;
  const reviewHash = hashReview({ sellerSlug: SLUG, rating: 5, text });
  const input = { sellerKey, secret, rating: 5, reviewHash };

  const registered = await step(
    "registerSeller (first call also syncs the wallet)",
    () => midnight.registerSeller(sellerKey),
  );
  say(`      tx ${registered.txId}`);
  const delivered = await step("addCommitment", () =>
    midnight.addCommitment(
      sellerKey,
      midnight.computeCommitment(secret, sellerKey),
    ),
  );
  say(`      tx ${delivered.txId}`);
  const first = await step("submitReviewServerSide (proof + tx)", () =>
    midnight.submitReviewServerSide(input),
  );
  say(`      result ${JSON.stringify(first)}`);
  const second = await step("same pass again", () =>
    midnight.submitReviewServerSide(input),
  );
  say(`      result ${JSON.stringify(second)}`);

  const state = await midnight.getSellerState(sellerKey);
  const recorded =
    first.status === "accepted" &&
    (await midnight.isReviewRecorded(sellerKey, first.nullifier, reviewHash));
  const log = await midnight.listReviews();
  say(
    `state ${JSON.stringify(state)}; review recorded: ${recorded}; review log length ${log.length}`,
  );

  const ok =
    first.status === "accepted" && second.status === "already_used" && recorded;
  say(
    ok
      ? "\nPASS: review accepted, reuse rejected, ledger shows it."
      : "\nFAIL: see results above.",
  );
  process.exit(ok ? 0 : 1);
}

main().catch((error: unknown) => {
  say(`FAIL  ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
