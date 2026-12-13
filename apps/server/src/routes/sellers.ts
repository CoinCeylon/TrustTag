/** Seller routes (INTERFACES §6): sign-up, profile, trust summary, reviews, reply and badge. */
import { Router } from "express";
import { CreateSellerInput, ReplyInput } from "@trusttag/shared";
import { z } from "zod";
import { renderBadgeSvg } from "../services/badge-svg.js";
import {
  listReviews,
  replyToReview,
  REVIEW_PAGE_MAX,
} from "../services/reviews.js";
import { buildTrustSummary } from "../services/trust-summary.js";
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

  router.get(
    "/sellers/:slug/trust",
    asyncHandler(async (req, res) => {
      res.json(await buildTrustSummary(deps, req.params.slug ?? ""));
    }),
  );

  router.get(
    "/sellers/:slug/reviews",
    asyncHandler(async (req, res) => {
      const query = ReviewsQuery.parse(req.query);
      res.json(await listReviews(deps.prisma, req.params.slug ?? "", query));
    }),
  );

  router.post(
    "/sellers/:slug/reviews/:reviewId/reply",
    asyncHandler(async (req, res) => {
      const { text } = ReplyInput.parse(req.body);
      res.json(
        await replyToReview(
          deps,
          req.params.slug ?? "",
          req.params.reviewId ?? "",
          text,
        ),
      );
    }),
  );

  router.get(
    "/sellers/:slug/badge.svg",
    asyncHandler(async (req, res) => {
      const summary = await buildTrustSummary(deps, req.params.slug ?? "");
      res.set("Content-Type", "image/svg+xml; charset=utf-8");
      res.set("Cache-Control", "public, max-age=60");
      // The badge is embedded on other websites, so allow it cross-origin.
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
      res.send(renderBadgeSvg(summary));
    }),
  );

  return router;
}

const ReviewsQuery = z.object({
  limit: z.coerce.number().int().min(1).max(REVIEW_PAGE_MAX).optional(),
  cursor: z.string().uuid().optional(),
});
