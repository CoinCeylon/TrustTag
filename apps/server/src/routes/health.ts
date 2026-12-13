/** GET /health → { ok, midnight, cardano } (docs/INTERFACES.md §6). */
import { Router } from "express";

/** Creates the health route. Cardano is always 'disabled' in interfaces v1.1. */
export function healthRouter(midnightMode: "real" | "mock"): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    res.json({ ok: true, midnight: midnightMode, cardano: "disabled" });
  });
  return router;
}
