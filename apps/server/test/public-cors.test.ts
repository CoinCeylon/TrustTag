import { randomBytes } from "node:crypto";
import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";
import { isPublicRead } from "../src/app.js";
import { makeTestApp } from "./helpers.js";

const SHOP = "https://some-shop.lk";
const WEB = "http://localhost:3000";
const { app } = makeTestApp();
const slug = `cors-${randomBytes(3).toString("hex")}`;

beforeAll(async () => {
  await request(app)
    .post("/api/sellers")
    .set("Origin", WEB)
    .send({ name: "Cors Shop", slug, phone: "0770000000" })
    .expect(201);
});

describe("public read routes are open to any website", () => {
  for (const suffix of ["", "/trust", "/reviews", "/badge.svg"]) {
    it(`GET /api/sellers/:slug${suffix} allows every origin`, async () => {
      const res = await request(app)
        .get(`/api/sellers/${slug}${suffix}`)
        .set("Origin", SHOP);
      expect(res.status).toBe(200);
      expect(res.headers["access-control-allow-origin"]).toBe("*");
    });
  }

  it("answers the browser preflight for a public read", async () => {
    const res = await request(app)
      .options(`/api/sellers/${slug}/reviews`)
      .set("Origin", SHOP)
      .set("Access-Control-Request-Method", "GET");
    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
});

describe("everything else stays limited to the TrustTag web app", () => {
  it("does not open the seller's private order list", async () => {
    const res = await request(app)
      .get(`/api/orders?sellerSlug=${slug}`)
      .set("Origin", SHOP);
    expect(res.headers["access-control-allow-origin"]).toBe(WEB);
  });

  it("does not open writes (create order, reply, courier, proof route)", async () => {
    for (const path of [
      "/api/orders",
      `/api/sellers/${slug}/reviews/x/reply`,
      "/api/courier/deliveries",
      "/api/midnight/submit-review",
    ]) {
      const res = await request(app)
        .options(path)
        .set("Origin", SHOP)
        .set("Access-Control-Request-Method", "POST");
      expect(res.headers["access-control-allow-origin"]).toBe(WEB);
    }
  });

  it("only treats GET-style requests to the four public paths as public", () => {
    expect(isPublicRead("GET", `/api/sellers/${slug}/trust`)).toBe(true);
    expect(isPublicRead("POST", `/api/sellers/${slug}/trust`)).toBe(false);
    expect(isPublicRead("GET", "/api/sellers")).toBe(false);
    expect(isPublicRead("GET", `/api/sellers/${slug}/reviews/x/reply`)).toBe(
      false,
    );
    expect(isPublicRead("GET", "/api/courier/parcels")).toBe(false);
  });
});
