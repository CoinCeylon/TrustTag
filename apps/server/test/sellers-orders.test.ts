import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import {
  Order,
  Seller,
  sellerKeyFromSlug,
  type CreateOrderInput,
} from "@trusttag/shared";
import type { MidnightClient } from "../src/chains.js";
import { registerSellersOnMockLedger } from "../src/services/sellers.js";
import {
  captureLogger,
  freshPrisma,
  makeTestApp,
  mockMidnight,
} from "./helpers.js";

const PHONE = "0771234567";
const ADDRESS = "12 Temple Road, Kandy";

function sellerBody(slug: string) {
  return { name: "Nimmi's Batiks", slug, phone: "0770000000" };
}

function orderBody(sellerSlug: string, item = "Batik saree"): CreateOrderInput {
  return {
    sellerSlug,
    item,
    priceLkr: 6500,
    buyerPhone: PHONE,
    deliveryAddress: ADDRESS,
  };
}

describe("POST /api/sellers", () => {
  it("registers the seller on Midnight and returns the public Seller (201)", async () => {
    const { app, midnight } = makeTestApp();
    const res = await request(app)
      .post("/api/sellers")
      .send(sellerBody("nimmis-batiks"));
    expect(res.status).toBe(201);
    const seller = Seller.parse(res.body);
    expect(seller.slug).toBe("nimmis-batiks");
    expect(seller.sellerKey).toBe(sellerKeyFromSlug("nimmis-batiks"));
    expect(seller.midnightRegistered).toBe(true);
    expect(res.body).not.toHaveProperty("phone");
    expect((await midnight.getSellerState(seller.sellerKey)).registered).toBe(
      true,
    );
  });

  it("rejects a taken slug with 409 SLUG_TAKEN, without a second chain call", async () => {
    const base = mockMidnight();
    const registerSeller = vi.fn(base.registerSeller);
    const { app } = makeTestApp({ midnight: { ...base, registerSeller } });
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("taken-shop"))
      .expect(201);
    const res = await request(app)
      .post("/api/sellers")
      .send(sellerBody("taken-shop"));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("SLUG_TAKEN");
    expect(registerSeller).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid body with 400 VALIDATION_FAILED", async () => {
    const { app } = makeTestApp();
    const res = await request(app)
      .post("/api/sellers")
      .send({ name: "X", slug: "Bad Slug!", phone: "1" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("returns 503 CHAIN_UNAVAILABLE and saves nothing when Midnight times out", async () => {
    const hanging: MidnightClient = {
      ...mockMidnight(),
      registerSeller: () => new Promise(() => {}),
    };
    const { app, prisma } = makeTestApp({
      midnight: hanging,
      chainTimeoutMs: 50,
    });
    const res = await request(app)
      .post("/api/sellers")
      .send(sellerBody("slow-shop"));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("CHAIN_UNAVAILABLE");
    expect(await prisma.seller.count()).toBe(0);
  });

  it("returns 503 and saves nothing when Midnight throws", async () => {
    const failing: MidnightClient = {
      ...mockMidnight(),
      registerSeller: () => Promise.reject(new Error("socket hang up")),
    };
    const { app, prisma } = makeTestApp({ midnight: failing });
    const res = await request(app)
      .post("/api/sellers")
      .send(sellerBody("down-shop"));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("CHAIN_UNAVAILABLE");
    expect(await prisma.seller.count()).toBe(0);
  });
});

describe("GET /api/sellers/:slug", () => {
  it("returns the seller, or 404 SELLER_NOT_FOUND", async () => {
    const { app } = makeTestApp();
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("lookup-shop"))
      .expect(201);
    const found = await request(app).get("/api/sellers/lookup-shop");
    expect(found.status).toBe(200);
    expect(Seller.parse(found.body).slug).toBe("lookup-shop");
    expect(found.body).not.toHaveProperty("phone");

    const missing = await request(app).get("/api/sellers/no-such-shop");
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("SELLER_NOT_FOUND");
  });
});

describe("POST /api/orders", () => {
  it("creates an order in status 'created' (201)", async () => {
    const { app } = makeTestApp();
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("order-shop"))
      .expect(201);
    const res = await request(app)
      .post("/api/orders")
      .send(orderBody("order-shop"));
    expect(res.status).toBe(201);
    const order = Order.parse(res.body);
    expect(order).toMatchObject({
      sellerSlug: "order-shop",
      item: "Batik saree",
      priceLkr: 6500,
      buyerPhone: PHONE,
      deliveryAddress: ADDRESS,
      status: "created",
      delivery: null,
    });
  });

  it("returns 404 SELLER_NOT_FOUND for an unknown seller", async () => {
    const { app } = makeTestApp();
    const res = await request(app)
      .post("/api/orders")
      .send(orderBody("ghost-shop"));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("SELLER_NOT_FOUND");
  });

  it("returns 400 VALIDATION_FAILED for a bad price", async () => {
    const { app } = makeTestApp();
    const res = await request(app)
      .post("/api/orders")
      .send({ ...orderBody("order-shop"), priceLkr: 12.5 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("never logs the buyer's phone or address", async () => {
    const { app, lines } = makeTestApp();
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("quiet-shop"))
      .expect(201);
    await request(app)
      .post("/api/orders")
      .send(orderBody("quiet-shop"))
      .expect(201);
    await request(app).get("/api/orders?sellerSlug=quiet-shop").expect(200);
    const out = lines.join("");
    expect(out).not.toContain(PHONE);
    expect(out).not.toContain(ADDRESS);
  });
});

describe("GET /api/orders?sellerSlug=", () => {
  it("lists only that seller's orders, newest first", async () => {
    const { app } = makeTestApp();
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("list-shop"))
      .expect(201);
    await request(app)
      .post("/api/sellers")
      .send(sellerBody("other-shop"))
      .expect(201);
    for (const item of ["first", "second", "third"]) {
      await request(app)
        .post("/api/orders")
        .send(orderBody("list-shop", item))
        .expect(201);
    }
    await request(app)
      .post("/api/orders")
      .send(orderBody("other-shop", "not mine"))
      .expect(201);

    const res = await request(app).get("/api/orders?sellerSlug=list-shop");
    expect(res.status).toBe(200);
    const orders = Order.array().parse(res.body);
    expect(orders.map((o) => o.item)).toEqual(["third", "second", "first"]);
  });

  it("requires sellerSlug (400) and a known seller (404)", async () => {
    const { app } = makeTestApp();
    expect((await request(app).get("/api/orders")).status).toBe(400);
    const res = await request(app).get("/api/orders?sellerSlug=ghost-shop");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("SELLER_NOT_FOUND");
  });
});

describe("registerSellersOnMockLedger", () => {
  async function seededPrisma() {
    const prisma = freshPrisma();
    for (const slug of ["shop-one", "shop-two"]) {
      await prisma.seller.create({
        data: {
          slug,
          name: slug,
          phone: "0770000000",
          sellerKey: sellerKeyFromSlug(slug),
        },
      });
    }
    return prisma;
  }

  it("re-registers every database seller in mock mode", async () => {
    const prisma = await seededPrisma();
    const registerSeller = vi.fn(mockMidnight().registerSeller);
    const midnight = { ...mockMidnight(), registerSeller };
    const count = await registerSellersOnMockLedger({
      prisma,
      midnight,
      logger: captureLogger().logger,
    });
    expect(count).toBe(2);
    expect(registerSeller.mock.calls.map(([key]) => key).sort()).toEqual(
      [sellerKeyFromSlug("shop-one"), sellerKeyFromSlug("shop-two")].sort(),
    );
  });

  it("does nothing in real mode", async () => {
    const prisma = await seededPrisma();
    const registerSeller = vi.fn();
    const midnight = {
      ...mockMidnight(),
      mode: "real" as const,
      registerSeller,
    };
    await registerSellersOnMockLedger({
      prisma,
      midnight,
      logger: captureLogger().logger,
    });
    expect(registerSeller).not.toHaveBeenCalled();
  });
});

describe("database privacy", () => {
  it("has no secret column anywhere and no order link on reviews", async () => {
    const prisma = freshPrisma();
    const tables = ["Seller", "Order", "Delivery", "Review"];
    for (const table of tables) {
      const columns = await prisma.$queryRawUnsafe<{ name: string }[]>(
        `PRAGMA table_info("${table}")`,
      );
      expect(columns.length).toBeGreaterThan(0);
      for (const { name } of columns) {
        expect(name.toLowerCase()).not.toMatch(/secret|pass(?!word)/);
      }
      if (table === "Review") {
        expect(columns.map((c) => c.name)).not.toContain("orderId");
      }
    }
  });
});
