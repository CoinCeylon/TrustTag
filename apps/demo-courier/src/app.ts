/**
 * The demo courier's own tracking system (Lanka Express). Not part of TrustTag.
 * GET /                     the dispatch page.
 * GET /parcels              parcels on the route.
 * POST /parcels             a shop books a parcel.
 * POST /parcels/:id/deliver the rider delivered it: TrustTag's delivery webhook is sent.
 * DELETE /parcels           clears the route.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COURIERS, type DeliveryEvent } from "@trusttag/shared";
import express, { type Express } from "express";
import type { Logger } from "pino";
import type { CourierSettings } from "./env.js";
import { asyncHandler, errorHandler } from "./errors.js";
import { ParcelStore } from "./parcels.js";
import { postJson } from "./post-json.js";

const PAGE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../public/index.html",
);

/** Creates the demo courier's Express app with an empty route. */
export function createCourierApp(
  settings: CourierSettings,
  logger: Logger,
): Express {
  const store = new ParcelStore();
  const app = express();
  app.use(express.json());

  app.get(
    "/",
    asyncHandler(async (_req, res) => {
      const html = await readFile(PAGE_PATH, "utf8");
      res
        .type("html")
        .send(html.replaceAll("{{SHOP_URL}}", settings.shopPageUrl));
    }),
  );

  app.get("/parcels", (_req, res) => {
    res.json({ items: store.list() });
  });

  app.post("/parcels", (req, res) => {
    const parcel = store.book(req.body);
    logger.info({ externalOrderId: parcel.externalOrderId }, "parcel booked");
    res.status(201).json(parcel);
  });

  app.delete("/parcels", (_req, res) => {
    store.clear();
    res.status(204).end();
  });

  app.post(
    "/parcels/:id/deliver",
    asyncHandler(async (req, res) => {
      const parcel = store.get(req.params.id ?? "");
      const event: DeliveryEvent = {
        sellerSlug: parcel.sellerSlug,
        externalOrderId: parcel.externalOrderId,
        courierId: COURIERS[0].id,
        deliveredAt: new Date().toISOString(),
      };
      // TrustTag's answer holds the demo SMS with the buyer's pass: never read or forwarded.
      await postJson(`${settings.apiUrl}/integrations/delivery-events`, event);
      parcel.status = "delivered";
      logger.info(
        { externalOrderId: parcel.externalOrderId },
        "parcel delivered",
      );
      res.json(parcel);
    }),
  );

  app.use(errorHandler(logger));
  return app;
}
