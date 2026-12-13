/**
 * Builds a seller's TrustSummary. The counts come from Midnight (getSellerState), never from
 * our own database, so the trust page shows what anyone can check on the ledger. Fraud flags
 * come from the seller's orders. Cardano is disabled in interfaces v1.1 (badge null).
 */
import type { TrustSummary } from "@trusttag/shared";
import { chainCall, type MidnightClient } from "../chains.js";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { computeFraudFlags } from "./fraud.js";
import { findSellerRow } from "./sellers.js";

/** Average rating to one decimal, or null with no reviews. */
export function ratingAverage(
  ratingSum: number,
  reviewCount: number,
): number | null {
  if (reviewCount === 0) return null;
  return Math.round((ratingSum / reviewCount) * 10) / 10;
}

/** The numbers the trust page, badge, widget and link preview show. */
export async function buildTrustSummary(
  deps: {
    prisma: PrismaClient;
    midnight: MidnightClient;
    logger: Logger;
    chainTimeoutMs?: number;
  },
  slug: string,
): Promise<TrustSummary> {
  const seller = await findSellerRow(deps.prisma, slug);
  const [state, orders] = await Promise.all([
    chainCall(
      "getSellerState",
      () => deps.midnight.getSellerState(seller.sellerKey),
      {
        logger: deps.logger,
        timeoutMs: deps.chainTimeoutMs,
      },
    ),
    deps.prisma.order.findMany({
      where: { sellerId: seller.id },
      select: { buyerPhone: true, deliveryAddress: true, createdAt: true },
    }),
  ]);
  return {
    sellerSlug: seller.slug,
    sellerName: seller.name,
    ratingAverage: ratingAverage(state.ratingSum, state.reviewCount),
    reviewCount: state.reviewCount,
    verifiedDeliveryCount: state.deliveryCount,
    activeSince: seller.createdAt.toISOString(),
    flags: computeFraudFlags(orders),
    badge: null,
    sources: {
      midnight: deps.midnight.mode === "real" ? "live" : "mock",
      cardano: "disabled",
    },
  };
}
