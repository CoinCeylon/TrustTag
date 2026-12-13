import { randomBytes } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import {
  ConfirmDeliveryResponse,
  Order,
  parseReviewLink,
  sellerKeyFromSlug,
  type OrderEvent,
} from "@trusttag/shared";
import { makeTestApp } from "./helpers.js";

type App = Parameters<typeof request>[0];

function uniqueSlug(prefix: string): string {
  return `${prefix}-${randomBytes(3).toString("hex")}`;
}

async function newSeller(app: App, slug: string): Promise<void> {
  await request(app)
    .post("/api/sellers")
    .send({ name: "Webhook Shop", slug, phone: "0770000000" })
    .expect(201);
}

function orderEvent(sellerSlug: string, externalOrderId = "SHOP-1001"): OrderEvent {
  return {
    sellerSlug,
    externalOrderId,
    item: "Batik saree",
    priceLkr: 6500,
    buyerPhone: "0771234567",
    deliveryAddress: "12 Temple Road, Kandy",
  };
}

function deliveryEvent(
  app: App,
  sellerSlug: string,
  externalOrderId = "SHOP-1001",
  courierId = "mock-courier-1",
) {
  return request(app)
    .post("/api/integrations/delivery-events")
    .send({ sellerSlug, externalOrderId, courierId });
}

async function smsCount(app: App): Promise<number> {
  const res = await request(app).get("/api/dev/sms").expect(200);
  return (res.body as unknown[]).length;
}

describe("POST /api/integrations/orders", () => {
  it("creates an order from a shop's event (201) that shows on the dashboard", async () => {
    const { app, prisma } = makeTestApp();
    const slug = uniqueSlug("hook-order");
    await newSeller(app, slug);
    const res = await request(app)
      .post("/api/integrations/orders")
      .send(orderEvent(slug))
      .expect(201);
    const order = Order.parse(res.body);
    expect(order.status).toBe("created");
    const list = await request(app).get(`/api/orders?sellerSlug=${slug}`);
    expect(list.body).toHaveLength(1);
    const row = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(row.source).toBe("webhook");
    expect(row.externalOrderId).toBe("SHOP-1001");
  });

  it("returns the same order (200) when the event is sent again", async () => {
    const { app, prisma } = makeTestApp();
    const slug = uniqueSlug("hook-retry");
    await newSeller(app, slug);
    const first = await request(app)
      .post("/api/integrations/orders")
      .send(orderEvent(slug))
      .expect(201);
    const again = await request(app)
      .post("/api/integrations/orders")
      .send(orderEvent(slug))
      .expect(200);
    expect(again.body.id).toBe(first.body.id);
    expect(await prisma.order.count()).toBe(1);
  });

  it("creates only one order when the same event arrives twice at once", async () => {
    const { app, prisma } = makeTestApp();
    const slug = uniqueSlug("hook-race");
    await newSeller(app, slug);
    const [a, b] = await Promise.all([
      request(app).post("/api/integrations/orders").send(orderEvent(slug)),
      request(app).post("/api/integrations/orders").send(orderEvent(slug)),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(a.body.id).toBe(b.body.id);
    expect(await prisma.order.count()).toBe(1);
  });

  it("gives 404 for an unknown seller and 400 without an order number", async () => {
    const { app } = makeTestApp();
    const missing = await request(app)
      .post("/api/integrations/orders")
      .send(orderEvent("no-such-shop"))
      .expect(404);
    expect(missing.body.error.code).toBe("SELLER_NOT_FOUND");
    const slug = uniqueSlug("hook-bad");
    await newSeller(app, slug);
    const bad = await request(app)
      .post("/api/integrations/orders")
      .send({ ...orderEvent(slug), externalOrderId: "" })
      .expect(400);
    expect(bad.body.error.code).toBe("VALIDATION_FAILED");
  });
});

describe("POST /api/integrations/delivery-events", () => {
  it("delivers the order: one commitment on Midnight and one SMS", async () => {
    const { app, prisma, midnight, lines } = makeTestApp();
    const slug = uniqueSlug("hook-deliver");
    await newSeller(app, slug);
    await request(app).post("/api/integrations/orders").send(orderEvent(slug));
    const smsBefore = await smsCount(app);

    const res = await deliveryEvent(app, slug).expect(200);
    const body = ConfirmDeliveryResponse.parse(res.body);
    expect(body.order.status).toBe("delivered");
    expect(body.order.delivery?.midnight?.txId).toBeTruthy();
    const link = parseReviewLink(body.sms?.link ?? "");
    expect(link?.sellerSlug).toBe(slug);
    expect(await smsCount(app)).toBe(smsBefore + 1);
    const state = await midnight.getSellerState(sellerKeyFromSlug(slug));
    expect(state.deliveryCount).toBe(1);

    // The pass secret is never stored or logged.
    const secret = link?.secret ?? "missing";
    const rows = JSON.stringify(
      await prisma.order.findMany({ include: { delivery: true } }),
    );
    expect(rows).not.toContain(secret);
    expect(lines.join("")).not.toContain(secret);
  });

  it("uses deliveredAt from the courier when given", async () => {
    const { app } = makeTestApp();
    const slug = uniqueSlug("hook-time");
    await newSeller(app, slug);
    await request(app).post("/api/integrations/orders").send(orderEvent(slug));
    const deliveredAt = "2026-12-13T08:30:00.000Z";
    const res = await request(app)
      .post("/api/integrations/delivery-events")
      .send({
        sellerSlug: slug,
        externalOrderId: "SHOP-1001",
        courierId: "mock-courier-1",
        deliveredAt,
      })
      .expect(200);
    expect(res.body.order.delivery.deliveredAt).toBe(deliveredAt);
  });

  it("a repeated event returns the order (200) with no second SMS or commitment", async () => {
    const { app, midnight } = makeTestApp();
    const slug = uniqueSlug("hook-repeat");
    await newSeller(app, slug);
    await request(app).post("/api/integrations/orders").send(orderEvent(slug));
    await deliveryEvent(app, slug).expect(200);
    const smsAfterFirst = await smsCount(app);

    const again = await deliveryEvent(app, slug).expect(200);
    expect(again.body.sms).toBeNull();
    expect(again.body.order.status).toBe("delivered");
    expect(await smsCount(app)).toBe(smsAfterFirst);
    const state = await midnight.getSellerState(sellerKeyFromSlug(slug));
    expect(state.deliveryCount).toBe(1);
  });

  it("gives 404 for an unknown order number and 403 for an unknown courier", async () => {
    const { app } = makeTestApp();
    const slug = uniqueSlug("hook-errors");
    await newSeller(app, slug);
    await request(app).post("/api/integrations/orders").send(orderEvent(slug));
    const missing = await deliveryEvent(app, slug, "SHOP-9999").expect(404);
    expect(missing.body.error.code).toBe("ORDER_NOT_FOUND");
    const courier = await deliveryEvent(app, slug, "SHOP-1001", "fake-courier").expect(
      403,
    );
    expect(courier.body.error.code).toBe("UNKNOWN_COURIER");
  });

  it("does not deliver an order made on the dashboard by mistake (no order number)", async () => {
    const { app } = makeTestApp();
    const slug = uniqueSlug("hook-manual");
    await newSeller(app, slug);
    await request(app)
      .post("/api/orders")
      .send({ ...orderEvent(slug), externalOrderId: undefined })
      .expect(201);
    await deliveryEvent(app, slug).expect(404);
  });
});
