/**
 * Pitch simulator for the v1.2 webhooks: plays "the seller's shop" and "the courier's system".
 * Usage: pnpm --filter @trusttag/server webhook:demo -- --seller <slug> [--api <url>] [--yes]
 *  1. The shop sends an order event: the order appears on the seller's dashboard by itself.
 *  2. (Enter, or --yes) The courier's system sends a delivery event: Midnight commitment + SMS.
 * API URL: --api, else NEXT_PUBLIC_API_URL from the root .env, else http://localhost:4000/api.
 * Never prints the review pass secret: tap the link in the demo SMS inbox instead.
 */
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import {
  ConfirmDeliveryResponse,
  Order,
  type DeliveryEvent,
  type OrderEvent,
} from "@trusttag/shared";
import type { z } from "zod";
import { loadRootEnv } from "../src/load-env.js";

const DEFAULT_API_URL = "http://localhost:4000/api";
const DEFAULT_WEB_URL = "http://localhost:3000";
const COURIER_ID = "mock-courier-1";

/** Writes one line to stdout (CLI output, not a log). */
function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** Value of a --flag from the command line. */
function flag(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

/** POSTs JSON and checks the status; on failure throws with only the server's error code. */
async function post<T>(
  url: string,
  body: unknown,
  okStatuses: number[],
  schema: z.ZodType<T>,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(`cannot reach ${url}. Is the server running?`);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!okStatuses.includes(res.status)) {
    const error = (
      json as { error?: { code?: string; message?: string } } | null
    )?.error;
    throw new Error(
      `POST ${url} → HTTP ${res.status}` +
        (error ? ` (${error.code}: ${error.message})` : ""),
    );
  }
  return schema.parse(json);
}

/** Waits for Enter unless --yes was given. */
async function pause(prompt: string): Promise<void> {
  if (process.argv.includes("--yes")) return;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  await rl.question(prompt);
  rl.close();
}

/** Runs the two webhook steps. */
async function main(): Promise<void> {
  loadRootEnv();
  const seller = flag("seller");
  if (!seller) {
    say("Usage: webhook:demo -- --seller <slug> [--api <url>] [--yes]");
    process.exit(1);
  }
  const api = (
    flag("api") ||
    process.env.NEXT_PUBLIC_API_URL ||
    DEFAULT_API_URL
  ).replace(/\/+$/, "");
  const web = (process.env.WEB_BASE_URL || DEFAULT_WEB_URL).replace(/\/+$/, "");
  const externalOrderId = `SHOP-${randomBytes(3).toString("hex").toUpperCase()}`;

  say(`\n[Shop's system] new order ${externalOrderId} → TrustTag webhook`);
  const orderEvent: OrderEvent = {
    sellerSlug: seller,
    externalOrderId,
    item: "Batik saree",
    priceLkr: 6500,
    buyerPhone: "0771234567",
    deliveryAddress: "12 Temple Road, Kandy",
  };
  const order = await post(
    `${api}/integrations/orders`,
    orderEvent,
    [200, 201],
    Order,
  );
  say(`  Order ${order.id} is on the dashboard: ${web}/dashboard/${seller}`);

  await pause("\nPress Enter when the courier delivers the parcel... ");

  say(`\n[Courier's system] ${externalOrderId} delivered → TrustTag webhook`);
  say("  Saving proof of delivery on Midnight (about 30 s on Preview)...");
  const started = Date.now();
  const deliveryEvent: DeliveryEvent = {
    sellerSlug: seller,
    externalOrderId,
    courierId: COURIER_ID,
  };
  const result = await post(
    `${api}/integrations/delivery-events`,
    deliveryEvent,
    [200],
    ConfirmDeliveryResponse,
  );
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const tx = result.order.delivery?.midnight;
  say(`  Delivered in ${seconds} s. Midnight tx: ${tx?.txId ?? "(none)"}`);
  if (tx?.explorerUrl) say(`  Explorer: ${tx.explorerUrl}`);
  say(
    result.sms
      ? `  Review link sent by SMS to ${result.sms.toMasked}. Tap it in ${web}/dev/sms`
      : "  No SMS (MOCK_SMS is off, or this order was already delivered).",
  );
  say("");
}

main().catch((err: unknown) => {
  say(`FAIL ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
