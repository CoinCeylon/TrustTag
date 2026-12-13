/** POST /sellers, GET /sellers/:slug (INTERFACES §6). Trust, reviews, reply and badge come later. */
import { Router } from "express";
import { CreateSellerInput } from "@trusttag/shared";
import {
  createSeller,
  findSellerRow,
  toSellerView,
  type SellerDeps,
} from "../services/sellers.js";
import { asyncHandler } from "./async-handler.js";

/** Creates the seller routes. */
export function sellersRouter(deps: SellerDeps): Router {
  const router = Router();

  router.post(
    "/sellers",
    asyncHandler(async (req, res) => {
      const input = CreateSellerInput.parse(req.body);
      res.status(201).json(await createSeller(deps, input));
    }),
  );

  router.get(
    "/sellers/:slug",
    asyncHandler(async (req, res) => {
      const row = await findSellerRow(deps.prisma, req.params.slug ?? "");
      res.json(toSellerView(row));
    }),
  );

  return router;
}
