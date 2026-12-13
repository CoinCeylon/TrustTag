/**
 * The ordered delivery steps of INTERFACES §6 (POST /courier/deliveries):
 * check order → new secret → commitment on Midnight → save delivery → SMS → forget the secret.
 *
 * Timeouts (PR #28 review, point 2): addCommitment can time out on our side and still land on
 * Midnight. So when it fails, the secret is kept in memory for that order only (never in the
 * database or the log), together with the seller's delivery count from before the call. On the
 * rider's retry, if the count went up the commitment landed: we finish with the same secret
 * instead of adding a second commitment. Otherwise the same commitment is sent again.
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
import { chainCall, type MidnightClient } from "../chains.js";
import type { PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";
import { ORDER_INCLUDE, toOrderView } from "./orders.js";
import { maskPhone, type SmsInbox } from "./sms.js";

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
  secret: Hex32;
  commitment: Hex32;
  deliveryCountBefore: number;
}

const pending = new Map<string, PendingDelivery>();
const inFlight = new Set<string>();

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
  const options = { logger: deps.logger, timeoutMs: deps.chainTimeoutMs };
  let attempt = pending.get(orderId);
  if (attempt) {
    const state = await chainCall(
      "getSellerState",
      () => deps.midnight.getSellerState(sellerKey),
      options,
    );
    if (state.deliveryCount > attempt.deliveryCountBefore) {
      deps.logger.info(
        { orderId },
        "earlier commitment landed; finishing the delivery",
      );
      return { secret: attempt.secret, ref: null };
    }
  } else {
    const secret = newReviewPassSecret();
    const state = await chainCall(
      "getSellerState",
      () => deps.midnight.getSellerState(sellerKey),
      options,
    );
    attempt = {
      secret,
      commitment: deps.midnight.computeCommitment(secret, sellerKey),
      deliveryCountBefore: state.deliveryCount,
    };
    pending.set(orderId, attempt);
  }
  const commitment = attempt.commitment;
  const ref = await chainCall(
    "addCommitment",
    () => deps.midnight.addCommitment(sellerKey, commitment),
    options,
  );
  return { secret: attempt.secret, ref };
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
  if (inFlight.has(input.orderId)) {
    throw new TrustTagError(
      "ORDER_NOT_DELIVERABLE",
      "This delivery is already being confirmed.",
    );
  }
  inFlight.add(input.orderId);
  try {
    const order = await deps.prisma.order.findUnique({
      where: { id: input.orderId },
      include: { ...ORDER_INCLUDE, seller: true },
    });
    if (!order)
      throw new TrustTagError("ORDER_NOT_FOUND", "No order with that ID.");
    if (order.status !== "created") {
      throw new TrustTagError(
        "ORDER_NOT_DELIVERABLE",
        "This order was already delivered.",
      );
    }

    const { secret, ref } = await commitOnMidnight(
      deps,
      order.id,
      order.seller.sellerKey,
    );

    // The commitment is on Midnight: only now update the database (never half-updated).
    const updated = await deps.prisma.$transaction(async (tx) => {
      await tx.delivery.create({
        data: {
          orderId: order.id,
          orderHash: hashOrder(order.id, order.seller.slug),
          courierId: input.courierId,
          deliveredAt: new Date(),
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
    inFlight.delete(input.orderId);
  }
}
