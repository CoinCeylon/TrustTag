/**
 * Server-only demo check: docs/DEMO_SCRIPT.md steps 1-6 against a running server, no website.
 * Usage: pnpm --filter @trusttag/server demo:check [-- --api http://localhost:4000/api]
 * API URL: --api, else NEXT_PUBLIC_API_URL from the root .env, else http://localhost:4000/api.
 * Prints PASS/FAIL per step and exits 1 on the first failure. Never prints the review pass secret.
 */
import { randomBytes } from "node:crypto";
import {
  ConfirmDeliveryResponse,
  HealthResponse,
  MockSms,
  Order,
  Review,
  Seller,
  SubmitReviewResult,
  TrustSummary,
  hashReview,
  parseReviewLink,
  sellerKeyFromSlug,
} from "@trusttag/shared";
import type { z } from "zod";
import { loadRootEnv } from "../src/load-env.js";

const DEFAULT_API_URL = "http://localhost:4000/api";
const COURIER_ID = "mock-courier-1";
const RATING = 5;
const REVIEW_TEXT = "Lovely saree, arrived on time!";

/** Writes one line to stdout (CLI output, not a log). */
function say(line: string): void {
  process.stdout.write(`${line}\n`);
}

/** A failed step; its message never contains the secret. */
class StepFailure extends Error {}

/** Reads --api from the command line, else the env, else the default. */
function apiUrl(): string {
  const flag = process.argv.indexOf("--api");
  const fromFlag = flag >= 0 ? process.argv[flag + 1] : undefined;
  return (
    fromFlag ||
    process.env.NEXT_PUBLIC_API_URL ||
    DEFAULT_API_URL
  ).replace(/\/+$/, "");
}

/**
 * Calls the API and checks the status. On a wrong status, reports only the server's error
 * code and message (never the request body, which may hold the secret).
 */
async function call<T>(
  api: string,
  method: "GET" | "POST",
  path: string,
  expectStatus: number,
  schema: z.ZodType<T>,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${api}${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new StepFailure(`cannot reach ${api}${path}. Is the server running?`);
  }
  const json: unknown = await res.json().catch(() => null);
  if (res.status !== expectStatus) {
    const error = (
      json as { error?: { code?: string; message?: string } } | null
    )?.error;
    throw new StepFailure(
      `${method} ${path} → HTTP ${res.status}, expected ${expectStatus}` +
        (error ? ` (${error.code}: ${error.message})` : ""),
    );
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new StepFailure(
      `${method} ${path} → response does not match the shared schema`,
    );
  }
  return parsed.data;
}

/** Throws a StepFailure unless the condition holds. */
function expect(condition: boolean, message: string): void {
  if (!condition) throw new StepFailure(message);
}

/** Runs one named step and prints PASS (with time) or FAIL. */
async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    const result = await run();
    say(`PASS  ${name}  (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    return result;
  } catch (err) {
    say(`FAIL  ${name}`);
    say(
      `      ${err instanceof StepFailure ? err.message : "unexpected error"}`,
    );
    throw err;
  }
}

/** The whole check, in DEMO_SCRIPT order. */
async function main(): Promise<void> {
  loadRootEnv();
  const api = apiUrl();
  // A fresh seller every run, so the check can be repeated on the same database.
  const slug = `demo-check-${randomBytes(3).toString("hex")}`;
  const sellerKey = sellerKeyFromSlug(slug);
  say(`TrustTag demo check against ${api} (seller ${slug})\n`);

  const health = await step("0. server is up", () =>
    call(api, "GET", "/health", 200, HealthResponse),
  );
  say(`      midnight: ${health.midnight}, cardano: ${health.cardano}`);
  if (health.midnight === "real")
    say("      real Midnight: each write takes about 25 s or more");

  await step("1a. create seller (registers on Midnight)", async () => {
    const seller = await call(api, "POST", "/sellers", 201, Seller, {
      name: "Demo Check Batiks",
      slug,
      phone: "0770000000",
    });
    expect(seller.sellerKey === sellerKey, "sellerKey is not sha256(slug)");
    expect(seller.midnightRegistered, "seller is not registered on Midnight");
  });

  const order = await step(
    "1b. create order (Batik saree, LKR 6,500)",
    async () => {
      const created = await call(api, "POST", "/orders", 201, Order, {
        sellerSlug: slug,
        item: "Batik saree",
        priceLkr: 6500,
        buyerPhone: "0771234567",
        deliveryAddress: "No. 1, Demo Lane, Colombo 03",
      });
      expect(created.status === "created", `order status is ${created.status}`);
      return created;
    },
  );

  const smsId = await step(
    "2a. courier marks the parcel delivered",
    async () => {
      const res = await call(
        api,
        "POST",
        "/courier/deliveries",
        200,
        ConfirmDeliveryResponse,
        {
          orderId: order.id,
          courierId: COURIER_ID,
        },
      );
      expect(
        res.order.status === "delivered",
        `order status is ${res.order.status}`,
      );
      expect(
        res.order.delivery?.midnight !== null,
        "no Midnight commitment recorded",
      );
      expect(res.sms !== null, "no SMS sent: is MOCK_SMS=true on the server?");
      return res.sms?.id ?? "";
    },
  );

  const pass = await step(
    "2b. read the review link from /dev/sms",
    async () => {
      const inbox = await call(api, "GET", "/dev/sms", 200, MockSms.array());
      const sms = inbox.find((message) => message.id === smsId);
      expect(sms !== undefined, "the delivery SMS is not in the inbox");
      const parsed = parseReviewLink(sms?.link ?? "");
      expect(parsed !== null, "the SMS link is not a valid review link");
      expect(
        parsed?.sellerSlug === slug,
        "the review link is for another seller",
      );
      return parsed as { sellerSlug: string; secret: string };
    },
  );

  const reviewHash = hashReview({
    sellerSlug: slug,
    rating: RATING,
    text: REVIEW_TEXT,
  });
  const submitBody = {
    sellerKey,
    secret: pass.secret,
    rating: RATING,
    reviewHash,
  };

  const accepted = await step(
    "4a. buyer submits the review proof (accepted)",
    async () => {
      const result = await call(
        api,
        "POST",
        "/midnight/submit-review",
        200,
        SubmitReviewResult,
        submitBody,
      );
      expect(
        result.status === "accepted",
        `submit-review returned '${result.status}'`,
      );
      return result as Extract<SubmitReviewResult, { status: "accepted" }>;
    },
  );

  await step("4b. review text is saved (POST /reviews)", async () => {
    const review = await call(api, "POST", "/reviews", 201, Review, {
      sellerSlug: slug,
      rating: RATING,
      text: REVIEW_TEXT,
      nullifier: accepted.nullifier,
      midnightTxId: accepted.midnight.txId,
    });
    expect(review.reviewHash === reviewHash, "saved reviewHash differs");
    expect(review.nullifier === accepted.nullifier, "saved nullifier differs");
  });

  await step("5. same pass again is refused (already_used)", async () => {
    const result = await call(
      api,
      "POST",
      "/midnight/submit-review",
      200,
      SubmitReviewResult,
      submitBody,
    );
    expect(
      result.status === "already_used",
      `submit-review returned '${result.status}'`,
    );
  });

  await step(
    "6. trust page shows 1 review and 1 verified delivery",
    async () => {
      const trust = await call(
        api,
        "GET",
        `/sellers/${slug}/trust`,
        200,
        TrustSummary,
      );
      expect(trust.reviewCount === 1, `reviewCount is ${trust.reviewCount}`);
      expect(
        trust.verifiedDeliveryCount === 1,
        `verifiedDeliveryCount is ${trust.verifiedDeliveryCount}`,
      );
      expect(
        trust.ratingAverage === RATING,
        `ratingAverage is ${trust.ratingAverage}`,
      );
    },
  );

  say("\nAll steps passed.");
}

main().catch(() => {
  say("\nDemo check FAILED (see the step above).");
  process.exit(1);
});
