/**
 * Webhooks (INTERFACES v1.2): a shop's system pushes new orders, a courier's system pushes
 * deliveries. Both are safe to retry: a repeated event never creates a second order, a second
 * commitment or a second SMS.
 */
import {
  TrustTagError,
  type ConfirmDeliveryResponse,
  type DeliveryEvent,
  type Order,
  type OrderEvent,
} from "@trusttag/shared";
import { Prisma } from "@prisma/client";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { ORDER_INCLUDE, toOrderView } from "./orders.js";
import { deliverOrder, isKnownCourier, type RelayDeps } from "./relay.js";
import { findSellerRow } from "./sellers.js";

/** What happened to an order event. */
export interface IngestResult {
  order: Order;
  /** False when this externalOrderId was already known (a retry). */
  created: boolean;
}

/** Finds a seller's order by the shop's own order number. */
function findByExternalId(
  prisma: PrismaClient,
  sellerId: string,
  externalOrderId: string,
) {
  return prisma.order.findUnique({
    where: { sellerId_externalOrderId: { sellerId, externalOrderId } },
    include: { ...ORDER_INCLUDE, seller: true },
  });
}

/** True for Prisma's "unique constraint failed" error (two identical events at once). */
function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
  );
}

/** Creates the order from a shop's event, or returns the one already made for it. */
export async function ingestOrderEvent(
  deps: { prisma: PrismaClient; logger: Logger },
  event: OrderEvent,
): Promise<IngestResult> {
  const seller = await findSellerRow(deps.prisma, event.sellerSlug);
  const existing = await findByExternalId(
    deps.prisma,
    seller.id,
    event.externalOrderId,
  );
  if (existing) return { order: toOrderView(existing), created: false };
  try {
    const row = await deps.prisma.order.create({
      data: {
        sellerId: seller.id,
        item: event.item,
        priceLkr: event.priceLkr,
        buyerPhone: event.buyerPhone,
        deliveryAddress: event.deliveryAddress,
        status: "created",
        externalOrderId: event.externalOrderId,
        source: "webhook",
      },
      include: ORDER_INCLUDE,
    });
    deps.logger.info(
      {
        sellerSlug: seller.slug,
        externalOrderId: event.externalOrderId,
        orderId: row.id,
      },
      "order created from webhook",
    );
    return { order: toOrderView(row), created: true };
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const raced = await findByExternalId(
      deps.prisma,
      seller.id,
      event.externalOrderId,
    );
    if (!raced) throw err;
    return { order: toOrderView(raced), created: false };
  }
}

/** Delivers the order named by a courier's event; a repeat returns the order with no SMS. */
export async function handleDeliveryEvent(
  deps: RelayDeps,
  event: DeliveryEvent,
): Promise<ConfirmDeliveryResponse> {
  if (!isKnownCourier(event.courierId)) {
    throw new TrustTagError(
      "UNKNOWN_COURIER",
      "This courier is not a TrustTag partner.",
    );
  }
  const seller = await findSellerRow(deps.prisma, event.sellerSlug);
  const order = await findByExternalId(
    deps.prisma,
    seller.id,
    event.externalOrderId,
  );
  if (!order) {
    throw new TrustTagError(
      "ORDER_NOT_FOUND",
      "No order with that order number for this seller.",
    );
  }
  if (order.status !== "created") {
    deps.logger.info(
      { sellerSlug: seller.slug, externalOrderId: event.externalOrderId },
      "delivery event repeated; order already delivered",
    );
    return { order: toOrderView(order), sms: null };
  }
  const deliveredAt = event.deliveredAt ? new Date(event.deliveredAt) : undefined;
  return deliverOrder(deps, order, event.courierId, deliveredAt);
}
