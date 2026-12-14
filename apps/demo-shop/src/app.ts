/**
 * The demo shop's own website and order system (Nimmi's Batiks). Not part of TrustTag.
 * GET /        the shop page, with TrustTag's one-line widget.
 * POST /orders a customer's order: sent to TrustTag's webhook, then handed to the courier.
 */
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CreateOrderInput,
  TrustTagError,
  type OrderEvent,
} from "@trusttag/shared";
import express, { type Express } from "express";
import type { Logger } from "pino";
import type { ShopSettings } from "./env.js";
import { asyncHandler, errorHandler } from "./errors.js";
import { postJson } from "./post-json.js";

const SHOP_NAME = "Nimmi's Batiks";
const PAGE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../public/index.html",
);

/** Reads the shop page and fills in where TrustTag and the courier are. */
async function renderPage(settings: ShopSettings): Promise<string> {
  const html = await readFile(PAGE_PATH, "utf8");
  return html
    .replaceAll("{{TRUSTTAG_URL}}", settings.webUrl)
    .replaceAll("{{COURIER_URL}}", settings.courierPageUrl);
}

/** Creates the demo shop's Express app. */
export function createShopApp(settings: ShopSettings, logger: Logger): Express {
  const app = express();
  app.use(express.json());

  app.get(
    "/",
    asyncHandler(async (_req, res) => {
      res.type("html").send(await renderPage(settings));
    }),
  );

  app.post(
    "/orders",
    asyncHandler(async (req, res) => {
      const input = CreateOrderInput.safeParse(req.body);
      if (!input.success) {
        throw new TrustTagError(
          "VALIDATION_FAILED",
          "Check the order details.",
        );
      }
      const orderNumber = `NB-${randomInt(1000, 10_000)}`;
      const event: OrderEvent = { ...input.data, externalOrderId: orderNumber };
      await postJson(`${settings.apiUrl}/integrations/orders`, event);
      const courierNotified = await bookCourier(settings, logger, event);
      logger.info({ orderNumber, courierNotified }, "order placed");
      res.status(201).json({ orderNumber, courierNotified });
    }),
  );

  app.use(errorHandler(logger));
  return app;
}

/** Hands the parcel to the courier (no phone or address). False if the courier is down. */
async function bookCourier(
  settings: ShopSettings,
  logger: Logger,
  event: OrderEvent,
): Promise<boolean> {
  try {
    await postJson(`${settings.courierApiUrl}/parcels`, {
      sellerSlug: event.sellerSlug,
      shopName: SHOP_NAME,
      externalOrderId: event.externalOrderId,
      item: event.item,
    });
    return true;
  } catch (err) {
    logger.warn({ reason: (err as Error).message }, "courier not booked");
    return false;
  }
}
