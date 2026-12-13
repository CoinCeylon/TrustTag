import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import {
  ConfirmDeliveryResponse,
  MidnightLedgerSnapshot,
  Review,
  ReviewPage,
  TrustSummary,
  hashReview,
  parseReviewLink,
  sellerKeyFromSlug,
} from "@trusttag/shared";
import { createApp } from "../src/app.js";
import type { MidnightClient } from "../src/chains.js";
import { computeFraudFlags } from "../src/services/fraud.js";
import { maskPhone } from "../src/services/sms.js";
import {
  captureLogger,
  freshPrisma,
  makeTestApp,
  mockMidnight,
  testEnv,
} from "./helpers.js";

async function sellerWithOrder(
  app: Parameters<typeof request>[0],
  slug: string,
  phone = "0771234567",
) {
  await request(app)
    .post("/api/sellers")
    .send({ name: "Test Shop", slug, phone: "0770000000" })
    .expect(201);
  const order = await request(app)
    .post("/api/orders")
    .send({
      sellerSlug: slug,
      item: "Batik saree",
      priceLkr: 6500,
      buyerPhone: phone,
      deliveryAddress: "12 Temple Road, Kandy",
    })
    .expect(201);
  return order.body.id as string;
}

function deliver(
  app: Parameters<typeof request>[0],
  orderId: string,
  courierId = "mock-courier-1",
) {
  return request(app)
    .post("/api/courier/deliveries")
    .send({ orderId, courierId });
}

/** Delivers an order and returns the review pass from the demo SMS. */
async function deliveredPass(
  app: Parameters<typeof request>[0],
  slug: string,
): Promise<string> {
  const orderId = await sellerWithOrder(app, slug);
  const res = await deliver(app, orderId).expect(200);
  const body = ConfirmDeliveryResponse.parse(res.body);
  const parsed = parseReviewLink(body.sms?.link ?? "");
  if (!parsed) throw new Error("no review link");
  return parsed.secret;
}

async function postReview(
  app: Parameters<typeof request>[0],
  slug: string,
  secret: string,
  text = "Lovely saree!",
) {
  const rating = 5;
  const submit = await request(app)
    .post("/api/midnight/submit-review")
    .send({
      sellerKey: sellerKeyFromSlug(slug),
      secret,
      rating,
      reviewHash: hashReview({ sellerSlug: slug, rating, text }),
    })
    .expect(200);
  return {
    submit: submit.body,
    review: await request(app)
      .post("/api/reviews")
      .send({
        sellerSlug: slug,
        rating,
        text,
        nullifier: submit.body.nullifier,
        midnightTxId: submit.body.midnight?.txId ?? "x",
      }),
  };
}

describe("courier routes", () => {
  it("lists created parcels with the buyer phone masked", async () => {
    const { app } = makeTestApp();
    const orderId = await sellerWithOrder(app, "parcel-shop");
    const res = await request(app).get("/api/courier/parcels").expect(200);
    const parcel = res.body.find((o: { id: string }) => o.id === orderId);
    expect(parcel.buyerPhone).toBe("07X XXX 4567");
    expect(parcel.deliveryAddress).toBe("12 Temple Road, Kandy");
  });

  it("delivers once: commitment on Midnight, review link by SMS, then 409", async () => {
    const { app, midnight, lines } = makeTestApp();
    const orderId = await sellerWithOrder(app, "deliver-shop");
    const res = await deliver(app, orderId).expect(200);
    const body = ConfirmDeliveryResponse.parse(res.body);
    expect(body.order.status).toBe("delivered");
    expect(body.order.delivery?.midnight?.mock).toBe(true);
    const link = parseReviewLink(body.sms?.link ?? "");
    expect(link?.sellerSlug).toBe("deliver-shop");
    expect(
      (await midnight.getSellerState(sellerKeyFromSlug("deliver-shop")))
        .deliveryCount,
    ).toBe(1);
    expect(lines.join("")).not.toContain(link?.secret);
    const again = await deliver(app, orderId).expect(409);
    expect(again.body.error.code).toBe("ORDER_NOT_DELIVERABLE");
  });

  it("refuses an unknown courier with 403 and an unknown order with 404", async () => {
    const { app } = makeTestApp();
    const orderId = await sellerWithOrder(app, "courier-shop");
    expect(
      (await deliver(app, orderId, "fake-courier").expect(403)).body.error.code,
    ).toBe("UNKNOWN_COURIER");
    expect(
      (await deliver(app, "00000000-0000-4000-8000-000000000099").expect(404))
        .body.error.code,
    ).toBe("ORDER_NOT_FOUND");
  });

  it("after a timed-out commitment that landed, the retry finishes without a second commitment", async () => {
    const base = mockMidnight();
    let first = true;
    const addCommitment = vi.fn(
      async (sellerKey: string, commitment: string) => {
        const ref = await base.addCommitment(sellerKey, commitment);
        if (first) {
          first = false;
          await new Promise((resolve) => setTimeout(resolve, 100)); // lands, then times out
        }
        return ref;
      },
    );
    const { app } = makeTestApp({
      midnight: { ...base, addCommitment },
      chainTimeoutMs: 50,
    });
    const orderId = await sellerWithOrder(app, "timeout-shop");
    expect((await deliver(app, orderId).expect(503)).body.error.code).toBe(
      "CHAIN_UNAVAILABLE",
    );
    await new Promise((resolve) => setTimeout(resolve, 80));
    const res = await deliver(app, orderId).expect(200);
    expect(addCommitment).toHaveBeenCalledTimes(1);
    expect(res.body.sms.link).toContain("#pass=");
    expect(
      (await base.getSellerState(sellerKeyFromSlug("timeout-shop")))
        .deliveryCount,
    ).toBe(1);
  });

  it("GET /dev/sms is 404 when MOCK_SMS is off", async () => {
    const { logger } = captureLogger();
    const app = createApp({
      env: testEnv({ MOCK_SMS: "false" }),
      logger,
      prisma: freshPrisma(),
      midnight: mockMidnight(),
    });
    await request(app).get("/api/dev/sms").expect(404);
  });
});

describe("reviews", () => {
  it("accepts one review per pass and refuses the second try", async () => {
    const { app } = makeTestApp();
    const secret = await deliveredPass(app, "review-shop");
    const { submit, review } = await postReview(app, "review-shop", secret);
    expect(submit.status).toBe("accepted");
    expect(review.status).toBe(201);
    const saved = Review.parse(review.body);
    expect(saved.nullifier).toBe(submit.nullifier);
    expect(saved.cardano).toBeNull();
    const second = await postReview(app, "review-shop", secret);
    expect(second.submit.status).toBe("already_used");
  });

  it("rejects a review that is not on the ledger", async () => {
    const { app } = makeTestApp();
    await sellerWithOrder(app, "ghost-shop");
    const res = await request(app)
      .post("/api/reviews")
      .send({
        sellerSlug: "ghost-shop",
        rating: 5,
        text: "Fake",
        nullifier: "c".repeat(64),
        midnightTxId: "x",
      })
      .expect(400);
    expect(res.body.error.code).toBe("REVIEW_NOT_ON_LEDGER");
  });

  it("lists reviews newest first with a cursor, and allows exactly one reply", async () => {
    const { app } = makeTestApp();
    // Two delivered orders, two reviews, one seller:
    const slug = "page-shop";
    await sellerWithOrder(app, slug);
    const orderTwo = await request(app)
      .post("/api/orders")
      .send({
        sellerSlug: slug,
        item: "Sarong",
        priceLkr: 2500,
        buyerPhone: "0772222222",
        deliveryAddress: "2 Lake Road, Galle",
      })
      .expect(201);
    const parcels = await request(app).get("/api/courier/parcels").expect(200);
    const ids = parcels.body
      .filter((o: { sellerSlug: string }) => o.sellerSlug === slug)
      .map((o: { id: string }) => o.id);
    expect(ids).toContain(orderTwo.body.id);
    for (const [i, id] of ids.entries()) {
      const res = await deliver(app, id).expect(200);
      const secret = parseReviewLink(res.body.sms.link)?.secret ?? "";
      await postReview(app, slug, secret, `Review ${i}`);
    }
    const page1 = ReviewPage.parse(
      (
        await request(app)
          .get(`/api/sellers/${slug}/reviews?limit=1`)
          .expect(200)
      ).body,
    );
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).not.toBeNull();
    const page2 = ReviewPage.parse(
      (
        await request(app)
          .get(
            `/api/sellers/${slug}/reviews?limit=1&cursor=${page1.nextCursor}`,
          )
          .expect(200)
      ).body,
    );
    expect(page2.items[0]?.id).not.toBe(page1.items[0]?.id);
    const reviewId = page1.items[0]?.id;
    const reply = await request(app)
      .post(`/api/sellers/${slug}/reviews/${reviewId}/reply`)
      .send({ text: "Thank you!" })
      .expect(200);
    expect(reply.body.sellerReply).toBe("Thank you!");
    const again = await request(app)
      .post(`/api/sellers/${slug}/reviews/${reviewId}/reply`)
      .send({ text: "Edit" })
      .expect(409);
    expect(again.body.error.code).toBe("REVIEW_ALREADY_EXISTS");
  });
});

describe("trust summary, badge and mock ledger", () => {
  it("takes the numbers from Midnight", async () => {
    const { app } = makeTestApp();
    const secret = await deliveredPass(app, "trust-shop");
    await postReview(app, "trust-shop", secret);
    const summary = TrustSummary.parse(
      (await request(app).get("/api/sellers/trust-shop/trust").expect(200))
        .body,
    );
    expect(summary).toMatchObject({
      ratingAverage: 5,
      reviewCount: 1,
      verifiedDeliveryCount: 1,
      badge: null,
    });
    expect(summary.sources).toEqual({ midnight: "mock", cardano: "disabled" });
  });

  it("serves the badge as SVG", async () => {
    const { app } = makeTestApp();
    await sellerWithOrder(app, "badge-shop");
    const res = await request(app)
      .get("/api/sellers/badge-shop/badge.svg")
      .expect(200);
    expect(res.headers["content-type"]).toContain("image/svg+xml");
    const svg = Buffer.isBuffer(res.body)
      ? res.body.toString("utf8")
      : res.text;
    expect(svg).toContain("0 verified deliveries");
  });

  it("serves the mock ledger, and 404 when Midnight is real", async () => {
    const { app } = makeTestApp();
    await sellerWithOrder(app, "ledger-shop");
    MidnightLedgerSnapshot.parse(
      (await request(app).get("/api/dev/midnight-ledger").expect(200)).body,
    );
    const real: MidnightClient = { ...mockMidnight(), mode: "real" };
    const realApp = makeTestApp({ midnight: real }).app;
    await request(realApp).get("/api/dev/midnight-ledger").expect(404);
  });
});

describe("fraud flags and phone masking", () => {
  const order = (buyerPhone: string, deliveryAddress: string, minutes = 0) => ({
    buyerPhone,
    deliveryAddress,
    createdAt: new Date(Date.UTC(2026, 11, 13, 8, minutes)),
  });

  it("flags repeated addresses and phones after normalising", () => {
    const flags = computeFraudFlags([
      order("0771234567", "12 Temple Road, Kandy", 0),
      order("+94 77 123 4567", "12 temple road kandy", 90),
      order("077-123-4567", "12, Temple Road,  Kandy.", 200),
    ]);
    expect(flags.map((f) => f.code).sort()).toEqual([
      "REPEATED_ADDRESS",
      "REPEATED_PHONE",
    ]);
  });

  it("flags 10 orders within an hour, not 9", () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        order(`07700000${10 + i}`, `${i} Road`, i * 5),
      );
    expect(computeFraudFlags(many(9))).toEqual([]);
    expect(computeFraudFlags(many(10)).map((f) => f.code)).toEqual([
      "BURST_OF_ORDERS",
    ]);
  });

  it("masks phone numbers", () => {
    expect(maskPhone("0771234567")).toBe("07X XXX 4567");
  });
});
