/**
 * The ordered delivery steps of INTERFACES §6 (POST /courier/deliveries):
 * check order → new secret → commitment on Midnight → save delivery → SMS → forget the secret.
 *
 * Timeouts (PR #28 review point 2, and P1 in discussion #23): addCommitment can time out on our
 * side and still land on Midnight. So when it fails, the secret is kept in memory for that order
 * only (never in the database or the log), together with the seller's delivery count from
 * before the call. On the rider's retry, if the count went up the commitment landed: we finish
 * with the same secret instead of adding a second commitment. Otherwise the same commitment is
 * sent again (if both land, the count is one too high, but the link still allows one review).
 *
 * Deliveries for one seller run one at a time, and a successful delivery raises the baseline of
 * that seller's other pending deliveries, so the count comparison stays correct. Midnight
 * writes get a longer limit than reads, because midnight-client itself allows up to 240 s.
 */
import {
  COURIERS,
  TrustTagError,
  buildReviewLink,
  hashOrder,
  newReviewPassSecret,
  type ChainRef,
  type ConfirmDeliveryInput,
  type ConfirmDeliveryResponse,
  type Hex32,
  type Order,
} from "@trusttag/shared";
import type {
  Delivery as DeliveryRow,
  Order as OrderRow,
  Seller as SellerRow,
} from "@prisma/client";
import { chainCall, type MidnightClient } from "../chains.js";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { ORDER_INCLUDE, toOrderView } from "./orders.js";
import { maskPhone, type SmsInbox } from "./sms.js";

/** Longest a Midnight write may take here: longer than midnight-client's own 240 s limit. */
export const WRITE_TIMEOUT_MS = 250_000;

/** What the relay needs. */
export interface RelayDeps {
  prisma: PrismaClient;
  midnight: MidnightClient;
  logger: Logger;
  sms: SmsInbox | null;
  webBaseUrl: string;
  chainTimeoutMs?: number;
}

/** A delivery whose commitment may or may not have landed. Memory only. */
interface PendingDelivery {
  sellerKey: Hex32;
  secret: Hex32;
  commitment: Hex32;
  deliveryCountBefore: number;
}

/** Pending deliveries by order ID. */
const pending = new Map<string, PendingDelivery>();
/** Sellers with a delivery being confirmed right now (one at a time per seller). */
const inFlight = new Set<Hex32>();

/** True if this courier ID is one of ours. */
export function isKnownCourier(courierId: unknown): boolean {
  return COURIERS.some((courier) => courier.id === courierId);
}

/** Parcels waiting for a rider: every order still 'created', buyer phone masked. */
export async function listParcels(prisma: PrismaClient): Promise<Order[]> {
  const rows = await prisma.order.findMany({
    where: { status: "created" },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: ORDER_INCLUDE,
  });
  return rows.map((row) => ({
    ...toOrderView(row),
    buyerPhone: maskPhone(row.buyerPhone),
  }));
}

/** Adds the commitment, or finds that an earlier timed-out attempt already added it. */
async function commitOnMidnight(
  deps: RelayDeps,
  orderId: string,
  sellerKey: Hex32,
): Promise<{ secret: Hex32; ref: ChainRef | null }> {
  const readOptions = { logger: deps.logger, timeoutMs: deps.chainTimeoutMs };
  const writeOptions = {
    logger: deps.logger,
    timeoutMs: deps.chainTimeoutMs ?? WRITE_TIMEOUT_MS,
  };
  const state = await chainCall(
    "getSellerState",
    () => deps.midnight.getSellerState(sellerKey),
    readOptions,
  );
  let attempt = pending.get(orderId);
  if (attempt && state.deliveryCount > attempt.deliveryCountBefore) {
    deps.logger.info(
      { orderId },
      "earlier commitment landed; finishing the delivery",
    );
    return { secret: attempt.secret, ref: null };
  }
  if (!attempt) {
    const secret = newReviewPassSecret();
    attempt = {
      sellerKey,
      secret,
      commitment: deps.midnight.computeCommitment(secret, sellerKey),
      deliveryCountBefore: state.deliveryCount,
    };
    pending.set(orderId, attempt);
  }
  const { commitment, secret } = attempt;
  const ref = await chainCall(
    "addCommitment",
    () => deps.midnight.addCommitment(sellerKey, commitment),
    writeOptions,
  );
  return { secret, ref };
}

/** A delivery for this seller landed: their other pending deliveries now expect one more. */
function raiseOtherBaselines(orderId: string, sellerKey: Hex32): void {
  for (const [otherId, other] of pending) {
    if (otherId !== orderId && other.sellerKey === sellerKey) {
      other.deliveryCountBefore += 1;
    }
  }
}

/** Confirms a delivery and sends the buyer their one-time review link. */
export async function confirmDelivery(
  deps: RelayDeps,
  input: ConfirmDeliveryInput,
): Promise<ConfirmDeliveryResponse> {
  if (!isKnownCourier(input.courierId)) {
    throw new TrustTagError(
      "UNKNOWN_COURIER",
      "This courier is not a TrustTag partner.",
    );
  }
  const order = await deps.prisma.order.findUnique({
    where: { id: input.orderId },
    include: { ...ORDER_INCLUDE, seller: true },
  });
  if (!order) {
    throw new TrustTagError("ORDER_NOT_FOUND", "No order with that ID.");
  }
  if (order.status !== "created") {
    throw new TrustTagError(
      "ORDER_NOT_DELIVERABLE",
      "This order was already delivered.",
    );
  }
  return deliverOrder(deps, order, input.courierId);
}

/** An order row loaded with its full seller, ready for deliverOrder. */
export type DeliverableOrder = OrderRow & {
  seller: SellerRow;
  delivery: DeliveryRow | null;
};

/**
 * Delivers a checked, still-'created' order: commitment on Midnight, save, SMS, forget the
 * secret. Shared by the rider route and (later) courier webhooks. Without `deliveredAt`, the
 * delivery is stamped when it is saved, as before.
 */
export async function deliverOrder(
  deps: RelayDeps,
  order: DeliverableOrder,
  courierId: string,
  deliveredAt?: Date,
): Promise<ConfirmDeliveryResponse> {
  const sellerKey = order.seller.sellerKey;
  if (inFlight.has(sellerKey)) {
    throw new TrustTagError(
      "ORDER_NOT_DELIVERABLE",
      "Another delivery for this seller is being confirmed. Try again in a moment.",
    );
  }
  inFlight.add(sellerKey);
  try {
    const { secret, ref } = await commitOnMidnight(deps, order.id, sellerKey);
    raiseOtherBaselines(order.id, sellerKey);

    // The commitment is on Midnight: only now update the database (never half-updated).
    const updated = await deps.prisma.$transaction(async (tx) => {
      await tx.delivery.create({
        data: {
          orderId: order.id,
          orderHash: hashOrder(order.id, order.seller.slug),
          courierId,
          deliveredAt: deliveredAt ?? new Date(),
          midnightTxId: ref?.txId ?? null,
          midnightExplorerUrl: ref?.explorerUrl ?? null,
          midnightMock: ref?.mock ?? null,
        },
      });
      return tx.order.update({
        where: { id: order.id },
        data: { status: "delivered" },
        include: ORDER_INCLUDE,
      });
    });

    const link = buildReviewLink(deps.webBaseUrl, order.seller.slug, secret);
    const sms = deps.sms
      ? deps.sms.sendReviewLink({
          toPhone: order.buyerPhone,
          sellerName: order.seller.name,
          link,
        })
      : null;
    pending.delete(order.id); // forget the secret: from here it only exists in the SMS
    deps.logger.info(
      { sellerSlug: order.seller.slug, orderId: order.id },
      "delivery confirmed",
    );
    return { order: toOrderView(updated), sms };
  } finally {
    inFlight.delete(sellerKey);
  }
}
