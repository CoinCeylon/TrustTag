/**
 * Reviews: saving one after Midnight accepted it (INTERFACES §6, POST /reviews), listing a
 * seller's reviews, and the seller's single public reply. There is no edit and no delete.
 */
import {
  TrustTagError,
  hashReview,
  type CreateReviewInput,
  type Review,
  type ReviewPage,
} from "@trusttag/shared";
import type { Review as ReviewRow } from "@prisma/client";
import { chainCall, type MidnightClient } from "../chains.js";
import { isUniqueViolation, type PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { findSellerRow } from "./sellers.js";

/** What the review services need. */
export interface ReviewDeps {
  prisma: PrismaClient;
  midnight: MidnightClient;
  logger: Logger;
  chainTimeoutMs?: number;
  /** How long to wait for the indexer to show a fresh review (real mode). */
  ledgerWaitMs?: number;
}

const DEFAULT_LEDGER_WAIT_MS = 30_000;
const LEDGER_POLL_MS = 2_000;

export const REVIEW_PAGE_DEFAULT = 20;
export const REVIEW_PAGE_MAX = 50;

/** Public view of a review: no buyer data, nothing that links it to an order. */
export function toReviewView(row: ReviewRow, sellerSlug: string): Review {
  return {
    id: row.id,
    sellerSlug,
    rating: row.rating,
    text: row.text,
    reviewHash: row.reviewHash,
    nullifier: row.nullifier,
    createdAt: row.createdAt.toISOString(),
    verifiedPurchase: true,
    midnight: {
      chain: "midnight",
      txId: row.midnightTxId,
      explorerUrl: row.midnightExplorerUrl,
      mock: row.midnightMock,
    },
    cardano: null,
    sellerReply: row.sellerReply,
  };
}

function duplicate(): TrustTagError {
  return new TrustTagError(
    "REVIEW_ALREADY_EXISTS",
    "This review has already been posted.",
  );
}

/**
 * Waits until the ledger shows the review. In mock mode it is there at once; in real mode the
 * indexer can lag a few seconds behind the confirmed transaction.
 */
async function waitForLedger(
  deps: ReviewDeps,
  args: [sellerKey: string, nullifier: string, reviewHash: string],
): Promise<boolean> {
  const deadline = Date.now() + (deps.ledgerWaitMs ?? DEFAULT_LEDGER_WAIT_MS);
  for (;;) {
    const found = await chainCall(
      "isReviewRecorded",
      () => deps.midnight.isReviewRecorded(...args),
      {
        logger: deps.logger,
        timeoutMs: deps.chainTimeoutMs,
      },
    );
    if (found || deps.midnight.mode === "mock" || Date.now() >= deadline)
      return found;
    await new Promise((resolve) => setTimeout(resolve, LEDGER_POLL_MS));
  }
}

/** Saves a review once the Midnight ledger shows it (steps 1–3 of POST /reviews). */
export async function createReview(
  deps: ReviewDeps,
  input: CreateReviewInput,
): Promise<Review> {
  const seller = await findSellerRow(deps.prisma, input.sellerSlug);
  const reviewHash = hashReview({
    sellerSlug: seller.slug,
    rating: input.rating,
    text: input.text,
  });

  if (
    await deps.prisma.review.findUnique({
      where: { nullifier: input.nullifier },
    })
  ) {
    throw duplicate();
  }
  const onLedger = await waitForLedger(deps, [
    seller.sellerKey,
    input.nullifier,
    reviewHash,
  ]);
  if (!onLedger) {
    throw new TrustTagError(
      "REVIEW_NOT_ON_LEDGER",
      "We can't find this review on the blockchain yet. Please try again in a moment.",
    );
  }

  try {
    const row = await deps.prisma.review.create({
      data: {
        sellerId: seller.id,
        rating: input.rating,
        text: input.text.trim(),
        reviewHash,
        nullifier: input.nullifier,
        midnightTxId: input.midnightTxId,
        midnightExplorerUrl: null,
        midnightMock: deps.midnight.mode === "mock",
      },
    });
    deps.logger.info(
      { sellerSlug: seller.slug, reviewId: row.id },
      "review saved",
    );
    return toReviewView(row, seller.slug);
  } catch (err) {
    if (isUniqueViolation(err)) throw duplicate(); // lost a race for the same nullifier
    throw err;
  }
}

/** One page of a seller's reviews, newest first. `cursor` is the last review ID of the previous page. */
export async function listReviews(
  prisma: PrismaClient,
  slug: string,
  options: { limit?: number; cursor?: string },
): Promise<ReviewPage> {
  const seller = await findSellerRow(prisma, slug);
  const limit = Math.min(
    Math.max(options.limit ?? REVIEW_PAGE_DEFAULT, 1),
    REVIEW_PAGE_MAX,
  );
  const rows = await prisma.review.findMany({
    where: { sellerId: seller.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
  });
  const items = rows
    .slice(0, limit)
    .map((row) => toReviewView(row, seller.slug));
  const last = items.at(-1);
  return { items, nextCursor: rows.length > limit && last ? last.id : null };
}

/** The seller's one public reply to a review. A second reply is refused. */
export async function replyToReview(
  deps: { prisma: PrismaClient; logger: Logger },
  slug: string,
  reviewId: string,
  text: string,
): Promise<Review> {
  const seller = await findSellerRow(deps.prisma, slug);
  const review = await deps.prisma.review.findFirst({
    where: { id: reviewId, sellerId: seller.id },
  });
  if (!review) {
    throw new TrustTagError(
      "VALIDATION_FAILED",
      "No review with that ID for this seller.",
    );
  }
  // Only set the reply if there is none yet, in one statement (no race between two replies).
  const { count } = await deps.prisma.review.updateMany({
    where: { id: review.id, sellerReply: null },
    data: { sellerReply: text },
  });
  if (count === 0) {
    throw new TrustTagError(
      "REVIEW_ALREADY_EXISTS",
      "This review already has a reply.",
    );
  }
  deps.logger.info({ sellerSlug: seller.slug, reviewId }, "seller replied");
  const row = await deps.prisma.review.findUniqueOrThrow({
    where: { id: review.id },
  });
  return toReviewView(row, seller.slug);
}
