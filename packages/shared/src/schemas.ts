/**
 * zod schemas for every shared object and request body. Types are inferred from them.
 * See docs/INTERFACES.md §2 and §6. Changing anything here is an interface change.
 */
import { z } from "zod";
import { COURIERS, LIMITS, SLUG_PATTERN } from "./constants.js";

export const Hex32Schema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, "Expected 64 lowercase hex characters");
export const IsoDate = z.string().datetime();
export const Slug = z
  .string()
  .min(LIMITS.slugMin)
  .max(LIMITS.slugMax)
  .regex(SLUG_PATTERN);
export const Rating = z
  .number()
  .int()
  .min(LIMITS.ratingMin)
  .max(LIMITS.ratingMax);
export const CourierIdSchema = z.enum(
  COURIERS.map((c) => c.id) as [string, ...string[]],
);

// ---------- Shared objects (§2) ----------

export const ChainName = z.enum(["midnight", "cardano"]);

export const ChainRef = z.object({
  chain: ChainName,
  txId: z.string().min(1),
  explorerUrl: z.string().url().nullable(),
  mock: z.boolean(),
});
export type ChainRef = z.infer<typeof ChainRef>;

export const Seller = z.object({
  id: z.string().uuid(),
  slug: Slug,
  name: z.string().min(LIMITS.sellerNameMin).max(LIMITS.sellerNameMax),
  createdAt: IsoDate,
  sellerKey: Hex32Schema,
  midnightRegistered: z.boolean(),
});
export type Seller = z.infer<typeof Seller>;

export const OrderStatus = z.enum(["created", "delivered", "reviewed"]);
export type OrderStatus = z.infer<typeof OrderStatus>;

export const DeliveryRecord = z.object({
  orderHash: Hex32Schema,
  courierId: CourierIdSchema,
  deliveredAt: IsoDate,
  midnight: ChainRef.nullable(),
  cardano: ChainRef.nullable(),
});
export type DeliveryRecord = z.infer<typeof DeliveryRecord>;

export const Order = z.object({
  id: z.string().uuid(),
  sellerSlug: Slug,
  item: z.string().min(1).max(120),
  priceLkr: z.number().int().nonnegative(),
  buyerPhone: z.string().min(9).max(15),
  deliveryAddress: z.string().min(5).max(300),
  status: OrderStatus,
  createdAt: IsoDate,
  delivery: DeliveryRecord.nullable(),
});
export type Order = z.infer<typeof Order>;

export const Review = z.object({
  id: z.string().uuid(),
  sellerSlug: Slug,
  rating: Rating,
  text: z.string().min(LIMITS.reviewTextMin).max(LIMITS.reviewTextMax),
  reviewHash: Hex32Schema,
  /** One-time stamp from the Midnight proof. Public on the ledger, not linkable to a buyer. Added in v1.1. */
  nullifier: Hex32Schema,
  createdAt: IsoDate,
  verifiedPurchase: z.literal(true),
  midnight: ChainRef,
  cardano: ChainRef.nullable(),
  sellerReply: z.string().max(LIMITS.reviewTextMax).nullable(),
});
export type Review = z.infer<typeof Review>;

export const FraudFlag = z.object({
  code: z.enum(["REPEATED_ADDRESS", "REPEATED_PHONE", "BURST_OF_ORDERS"]),
  message: z.string(),
  count: z.number().int().nonnegative(),
});
export type FraudFlag = z.infer<typeof FraudFlag>;

export const TrustSummary = z.object({
  sellerSlug: Slug,
  sellerName: z.string(),
  ratingAverage: z.number().min(1).max(5).nullable(),
  reviewCount: z.number().int().nonnegative(),
  verifiedDeliveryCount: z.number().int().nonnegative(),
  activeSince: IsoDate,
  flags: z.array(FraudFlag),
  badge: z
    .object({ assetId: z.string(), explorerUrl: z.string().url().nullable() })
    .nullable(),
  sources: z.object({
    midnight: z.enum(["live", "mock"]),
    cardano: z.enum(["live", "mock", "disabled"]),
  }),
});
export type TrustSummary = z.infer<typeof TrustSummary>;

export const MockSms = z.object({
  id: z.string(),
  toMasked: z.string(),
  body: z.string(),
  link: z.string().url(),
  sentAt: IsoDate,
});
export type MockSms = z.infer<typeof MockSms>;

export const SubmitReviewResult = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("accepted"),
    nullifier: Hex32Schema,
    midnight: ChainRef,
  }),
  z.object({ status: z.literal("already_used") }),
  z.object({ status: z.literal("invalid_pass") }),
  z.object({ status: z.literal("error"), message: z.string() }),
]);
export type SubmitReviewResult = z.infer<typeof SubmitReviewResult>;

export const SubmitStage = z.enum([
  "preparing",
  "proving",
  "submitting",
  "confirming",
]);
export type SubmitStage = z.infer<typeof SubmitStage>;

export const MidnightSellerState = z.object({
  registered: z.boolean(),
  deliveryCount: z.number().int().nonnegative(),
  reviewCount: z.number().int().nonnegative(),
  ratingSum: z.number().int().nonnegative(),
});
export type MidnightSellerState = z.infer<typeof MidnightSellerState>;

/** What the browser reads straight from Midnight for "Verify independently" (§4b, added in v1.1). */
export const OnChainSellerVerificationData = z.object({
  state: MidnightSellerState,
  /** reviewHashes recorded on Midnight for this seller, if the reader can list them. */
  reviewHashes: z.array(Hex32Schema).optional(),
  blockHeight: z.number().int().nonnegative().optional(),
  network: z.string().optional(),
  contractAddress: z.string().optional(),
});
export type OnChainSellerVerificationData = z.infer<
  typeof OnChainSellerVerificationData
>;

/** One review as stored on the Midnight public ledger, in ledger order (index from 0). v1.1. */
export const MidnightReviewRecord = z.object({
  index: z.number().int().nonnegative(),
  sellerKey: Hex32Schema,
  nullifier: Hex32Schema,
  reviewHash: Hex32Schema,
  rating: Rating,
});
export type MidnightReviewRecord = z.infer<typeof MidnightReviewRecord>;

/** Body of GET /api/dev/midnight-ledger (mock mode only): the whole mock ledger. v1.1. */
export const MidnightLedgerSnapshot = z.object({
  reviews: z.array(MidnightReviewRecord),
  sellers: z.array(
    z.object({ sellerKey: Hex32Schema, state: MidnightSellerState }),
  ),
});
export type MidnightLedgerSnapshot = z.infer<typeof MidnightLedgerSnapshot>;

// ---------- Request bodies (§6) ----------

export const CreateSellerInput = z.object({
  name: z.string().min(LIMITS.sellerNameMin).max(LIMITS.sellerNameMax),
  slug: Slug,
  phone: z.string().min(9).max(15),
});
export type CreateSellerInput = z.infer<typeof CreateSellerInput>;

export const CreateOrderInput = z.object({
  sellerSlug: Slug,
  item: z.string().min(1).max(120),
  priceLkr: z.number().int().nonnegative(),
  buyerPhone: z.string().min(9).max(15),
  deliveryAddress: z.string().min(5).max(300),
});
export type CreateOrderInput = z.infer<typeof CreateOrderInput>;

export const ConfirmDeliveryInput = z.object({
  orderId: z.string().uuid(),
  courierId: CourierIdSchema,
});
export type ConfirmDeliveryInput = z.infer<typeof ConfirmDeliveryInput>;

/** The shop's own order number (v1.2 webhooks). */
export const ExternalOrderId = z.string().trim().min(1).max(64);

/** v1.2: a shop's system pushes a new order (POST /integrations/orders). */
export const OrderEvent = CreateOrderInput.extend({
  externalOrderId: ExternalOrderId,
});
export type OrderEvent = z.infer<typeof OrderEvent>;

/** v1.2: a courier's system says a parcel was delivered (POST /integrations/delivery-events). */
export const DeliveryEvent = z.object({
  sellerSlug: Slug,
  externalOrderId: ExternalOrderId,
  courierId: CourierIdSchema,
  deliveredAt: IsoDate.optional(),
});
export type DeliveryEvent = z.infer<typeof DeliveryEvent>;

export const CreateReviewInput = z.object({
  sellerSlug: Slug,
  rating: Rating,
  text: z.string().trim().min(LIMITS.reviewTextMin).max(LIMITS.reviewTextMax),
  nullifier: Hex32Schema,
  midnightTxId: z.string().min(1),
});
export type CreateReviewInput = z.infer<typeof CreateReviewInput>;

export const ReplyInput = z.object({
  text: z.string().trim().min(1).max(LIMITS.reviewTextMax),
});
export type ReplyInput = z.infer<typeof ReplyInput>;

export const ServerSubmitReviewInput = z.object({
  sellerKey: Hex32Schema,
  secret: Hex32Schema,
  rating: Rating,
  reviewHash: Hex32Schema,
});
export type ServerSubmitReviewInput = z.infer<typeof ServerSubmitReviewInput>;

// ---------- Responses (§6) ----------

export const HealthResponse = z.object({
  ok: z.boolean(),
  midnight: z.enum(["real", "mock"]),
  cardano: z.enum(["real", "mock", "disabled"]),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const ReviewPage = z.object({
  items: z.array(Review),
  nextCursor: z.string().nullable(),
});
export type ReviewPage = z.infer<typeof ReviewPage>;

export const ConfirmDeliveryResponse = z.object({
  order: Order,
  sms: MockSms.nullable(),
});
export type ConfirmDeliveryResponse = z.infer<typeof ConfirmDeliveryResponse>;
