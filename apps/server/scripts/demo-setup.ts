/**
 * Creates the two demo sellers if they don't exist yet (safe to re-run):
 *  - Amaya's Cakes (amayas-cakes): a WhatsApp / Facebook Marketplace seller who works by hand.
 *  - Nimmi's Batiks (DEMO_SELLER): a connected seller whose shop and courier use the webhooks.
 * Usage: pnpm --filter @trusttag/server demo:setup [-- --api http://localhost:4000/api]
 * On real Midnight each new seller takes about 30 s (it is registered on chain).
 */
import { DEMO_SELLER, Seller, type CreateSellerInput } from "@trusttag/shared";
import { loadRootEnv } from "../src/load-env.js";

const DEFAULT_API_URL = "http://localhost:4000/api";

/** The demo sellers. Made-up contact numbers, not real people. */
const PERSONAS: CreateSellerInput[] = [
  { name: "Amaya's Cakes", slug: "amayas-cakes", phone: "0770000001" },
  { name: DEMO_SELLER.name, slug: DEMO_SELLER.slug, phone: "0770000000" },
];

/** Writes one line to stdout (CLI output, not a log). */
function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Reads --api from the command line, else the env, else the default. */
function apiUrl(): string {
  const at = process.argv.indexOf("--api");
  const fromFlag = at >= 0 ? process.argv[at + 1] : undefined;
  return (
    fromFlag ||
    process.env.NEXT_PUBLIC_API_URL ||
    DEFAULT_API_URL
  ).replace(/\/+$/, "");
}

/** Error text from an API error body, or the HTTP status. */
async function errorText(res: Response): Promise<string> {
  const json = (await res.json().catch(() => null)) as {
    error?: { code?: string; message?: string };
  } | null;
  return json?.error
    ? `${json.error.code}: ${json.error.message}`
    : `HTTP ${res.status}`;
}

/** Creates one seller unless it already exists. */
async function ensureSeller(api: string, input: CreateSellerInput): Promise<void> {
  const found = await fetch(`${api}/sellers/${input.slug}`);
  if (found.ok) {
    say(`SKIP  ${input.name} (${input.slug}) already exists`);
    return;
  }
  if (found.status !== 404) {
    throw new Error(`GET /sellers/${input.slug} → ${await errorText(found)}`);
  }
  say(`...   creating ${input.name} (${input.slug}) on Midnight`);
  const started = Date.now();
  const res = await fetch(`${api}/sellers`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  if (res.status !== 201) {
    throw new Error(`POST /sellers → ${await errorText(res)}`);
  }
  Seller.parse(await res.json());
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  say(`DONE  ${input.name} (${input.slug}) in ${seconds} s`);
}

/** Sets up both demo sellers, one after the other. */
async function main(): Promise<void> {
  loadRootEnv();
  const api = apiUrl();
  say(`TrustTag demo setup against ${api}`);
  for (const persona of PERSONAS) {
    await ensureSeller(api, persona);
  }
  say("\nReady. Open /demo on the website for the presenter guide.");
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  say(
    message.includes("fetch failed")
      ? `FAIL  cannot reach the server. Is it running?`
      : `FAIL  ${message}`,
  );
  process.exit(1);
});
