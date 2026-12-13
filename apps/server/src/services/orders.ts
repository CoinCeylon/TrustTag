/** Creating and listing a seller's orders. */
import {
  TrustTagError,
  type CreateOrderInput,
  type DeliveryRecord,
  type Order,
  type OrderStatus,
} from "@trusttag/shared";
import type {
  Delivery as DeliveryRow,
  Order as OrderRow,
} from "@prisma/client";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { findSellerRow } from "./sellers.js";

const ORDER_STATUSES: readonly OrderStatus[] = [
  "created",
  "delivered",
  "reviewed",
];

/** An order row with what the API view needs. */
export type OrderWithRelations = OrderRow & {
  seller: { slug: string };
  delivery: DeliveryRow | null;
};

/** Prisma `include` that loads everything toOrderView needs. */
export const ORDER_INCLUDE = {
  seller: { select: { slug: true } },
  delivery: true,
} as const;

function toStatus(value: string): OrderStatus {
  if ((ORDER_STATUSES as readonly string[]).includes(value)) {
    return value as OrderStatus;
  }
  throw new TrustTagError("INTERNAL", "Order has an unknown status.");
}

/** Delivery row → DeliveryRecord. Cardano is always null in interfaces v1.1. */
function toDeliveryView(row: DeliveryRow): DeliveryRecord {
  return {
    orderHash: row.orderHash,
    courierId: row.courierId,
    deliveredAt: row.deliveredAt.toISOString(),
    midnight:
      row.midnightTxId === null
        ? null
        : {
            chain: "midnight",
            txId: row.midnightTxId,
            explorerUrl: row.midnightExplorerUrl,
            mock: row.midnightMock ?? false,
          },
    cardano: null,
  };
}

/** Seller-dashboard view of an order (includes buyer phone and address). */
export function toOrderView(row: OrderWithRelations): Order {
  return {
    id: row.id,
    sellerSlug: row.seller.slug,
    item: row.item,
    priceLkr: row.priceLkr,
    buyerPhone: row.buyerPhone,
    deliveryAddress: row.deliveryAddress,
    status: toStatus(row.status),
    createdAt: row.createdAt.toISOString(),
    delivery: row.delivery ? toDeliveryView(row.delivery) : null,
  };
}

/** Creates an order in status 'created' for an existing seller. No chain call. */
export async function createOrder(
  deps: { prisma: PrismaClient; logger: Logger },
  input: CreateOrderInput,
): Promise<Order> {
  const seller = await findSellerRow(deps.prisma, input.sellerSlug);
  const row = await deps.prisma.order.create({
    data: {
      sellerId: seller.id,
      item: input.item,
      priceLkr: input.priceLkr,
      buyerPhone: input.buyerPhone,
      deliveryAddress: input.deliveryAddress,
      status: "created",
    },
    include: ORDER_INCLUDE,
  });
  deps.logger.info(
    { sellerSlug: seller.slug, orderId: row.id },
    "order created",
  );
  return toOrderView(row);
}

/** Lists a seller's orders, newest first. */
export async function listOrders(
  prisma: PrismaClient,
  sellerSlug: string,
): Promise<Order[]> {
  const seller = await findSellerRow(prisma, sellerSlug);
  const rows = await prisma.order.findMany({
    where: { sellerId: seller.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: ORDER_INCLUDE,
  });
  return rows.map(toOrderView);
}
