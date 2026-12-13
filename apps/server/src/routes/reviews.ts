/** POST /reviews: saves a review after the Midnight ledger shows it (INTERFACES §6). */
import { Router } from "express";
import { CreateReviewInput } from "@trusttag/shared";
import { createReview, type ReviewDeps } from "../services/reviews.js";
import { asyncHandler } from "./async-handler.js";

/** Creates the review route. */
export function reviewsRouter(deps: ReviewDeps): Router {
  const router = Router();
  router.post(
    "/reviews",
    asyncHandler(async (req, res) => {
      const input = CreateReviewInput.parse(req.body);
      res.status(201).json(await createReview(deps, input));
    }),
  );
  return router;
}
