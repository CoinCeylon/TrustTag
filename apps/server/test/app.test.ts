import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { TrustTagError } from "@trusttag/shared";
import { z } from "zod";
import { createApp, errorHandler } from "../src/app.js";
import { captureLogger, testEnv } from "./helpers.js";

function makeApp(midnightMode: "real" | "mock" = "mock") {
  const { logger, lines } = captureLogger();
  return { app: createApp({ env: testEnv(), logger, midnightMode }), lines };
}

describe("GET /api/health", () => {
  it("reports the Midnight mode and Cardano disabled", async () => {
    const res = await request(makeApp().app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      midnight: "mock",
      cardano: "disabled",
    });
  });

  it("reports real mode when the client is real", async () => {
    const res = await request(makeApp("real").app).get("/api/health");
    expect(res.body.midnight).toBe("real");
  });

  it("allows CORS from WEB_BASE_URL only", async () => {
    const res = await request(makeApp().app)
      .get("/api/health")
      .set("Origin", "http://localhost:3000");
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:3000",
    );
  });
});

describe("app basics", () => {
  it("returns 404 for unknown routes", async () => {
    const res = await request(makeApp().app).get("/api/nope");
    expect(res.status).toBe(404);
  });

  it("maps malformed JSON to VALIDATION_FAILED and does not log the body", async () => {
    const { app, lines } = makeApp();
    const res = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send('{"secret": "deadbeef", oops');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(lines.join("")).not.toContain("deadbeef");
  });

  it("rejects bodies over the size limit", async () => {
    const res = await request(makeApp().app)
      .post("/api/health")
      .send({ text: "x".repeat(200_000) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });

  it("logs requests without the query string", async () => {
    const { app, lines } = makeApp();
    await request(app).get("/api/health?sellerSlug=nimmis-batiks");
    const out = lines.join("");
    expect(out).toContain('"path":"/api/health"');
    expect(out).not.toContain("sellerSlug=");
  });
});

describe("errorHandler", () => {
  function appThrowing(err: unknown) {
    const { logger, lines } = captureLogger();
    const app = express();
    app.get("/boom", () => {
      throw err;
    });
    app.use(errorHandler(logger));
    return { app, lines };
  }

  it("maps TrustTagError to its code and HTTP status", async () => {
    const { app } = appThrowing(
      new TrustTagError("ORDER_NOT_FOUND", "No order with that ID."),
    );
    const res = await request(app).get("/boom");
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: "ORDER_NOT_FOUND", message: "No order with that ID." },
    });
  });

  it("maps a ZodError to VALIDATION_FAILED with field names", async () => {
    const parsed = z
      .object({ rating: z.number().max(5) })
      .safeParse({ rating: 9 });
    if (parsed.success) throw new Error("expected failure");
    const { app } = appThrowing(parsed.error);
    const res = await request(app).get("/boom");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
    expect(res.body.error.message).toContain("rating");
  });

  it("maps anything else to INTERNAL and logs it", async () => {
    const { app, lines } = appThrowing(new Error("db exploded"));
    const res = await request(app).get("/boom");
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      error: { code: "INTERNAL", message: "Something went wrong." },
    });
    expect(lines.join("")).toContain("db exploded");
  });
});
