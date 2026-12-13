/**
 * POST /midnight/submit-review (Decision 004, option C) and the mock-only
 * GET /dev/midnight-ledger (INTERFACES v1.1 §6).
 *
 * The submit body holds the buyer's review pass secret: it is validated, handed to
 * submitReviewServerSide once, and never stored or logged (the request log has no body).
 */
import { Router } from "express";
import {
  ServerSubmitReviewInput,
  type MidnightLedgerSnapshot,
} from "@trusttag/shared";
import { chainCall, type MidnightClient } from "../chains.js";
import { WRITE_TIMEOUT_MS } from "../services/relay.js";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { asyncHandler } from "./async-handler.js";

/** Creates the Midnight routes. */
export function midnightRouter(deps: {
  prisma: PrismaClient;
  midnight: MidnightClient;
  logger: Logger;
  chainTimeoutMs?: number;
}): Router {
  const router = Router();

  router.post(
    "/midnight/submit-review",
    asyncHandler(async (req, res) => {
      const input = ServerSubmitReviewInput.parse(req.body);
      const result = await chainCall(
        "submitReview",
        () => deps.midnight.submitReviewServerSide(input),
        {
          logger: deps.logger,
          timeoutMs: deps.chainTimeoutMs ?? WRITE_TIMEOUT_MS,
        },
      );
      res.json(result);
    }),
  );

  router.get(
    "/dev/midnight-ledger",
    asyncHandler(async (_req, res) => {
      if (deps.midnight.mode !== "mock") {
        res.sendStatus(404);
        return;
      }
      const sellers = await deps.prisma.seller.findMany({
        select: { sellerKey: true },
      });
      const snapshot: MidnightLedgerSnapshot = {
        reviews: await deps.midnight.listReviews(),
        sellers: await Promise.all(
          sellers.map(async ({ sellerKey }) => ({
            sellerKey,
            state: await deps.midnight.getSellerState(sellerKey),
          })),
        ),
      };
      res.json(snapshot);
    }),
  );

  return router;
}
