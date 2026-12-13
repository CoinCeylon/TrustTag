/** POST /orders, GET /orders?sellerSlug= (INTERFACES §6). Seller-dashboard routes. */
import { Router } from "express";
import { CreateOrderInput, Slug } from "@trusttag/shared";
import { z } from "zod";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { createOrder, listOrders } from "../services/orders.js";
import { asyncHandler } from "./async-handler.js";

const ListOrdersQuery = z.object({ sellerSlug: Slug });

/** Creates the order routes. */
export function ordersRouter(deps: {
  prisma: PrismaClient;
  logger: Logger;
}): Router {
  const router = Router();

  router.post(
    "/orders",
    asyncHandler(async (req, res) => {
      const input = CreateOrderInput.parse(req.body);
      res.status(201).json(await createOrder(deps, input));
    }),
  );

  router.get(
    "/orders",
    asyncHandler(async (req, res) => {
      const { sellerSlug } = ListOrdersQuery.parse(req.query);
      res.json(await listOrders(deps.prisma, sellerSlug));
    }),
  );

  return router;
}
