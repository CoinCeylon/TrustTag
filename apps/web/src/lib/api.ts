/**
 * Typed fetch helpers, one per server route (docs/INTERFACES.md §6). Every response is checked
 * against the zod schemas in @trusttag/shared, and every error becomes a TrustTagError.
 * Works in the browser and in server components.
 */
import {
  ConfirmDeliveryResponse,
  ERROR_CODES,
  HealthResponse,
  MockSms,
  Order,
  Review,
  ReviewPage,
  Seller,
  TrustSummary,
  TrustTagError,
  type ConfirmDeliveryInput,
  type CreateOrderInput,
  type CreateReviewInput,
  type CreateSellerInput,
  type ErrorCode,
} from "@trusttag/shared";
import { z } from "zod";
import { STRINGS } from "./strings";

const DEFAULT_API_URL = "http://localhost:4000/api";

/** Base URL of the server API, without a trailing slash. */
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL
).replace(/\/+$/, "");

/** Thrown when a route answers 404 without an error body (e.g. /dev/sms when MOCK_SMS is off). */
export class NotAvailableError extends Error {
  constructor() {
    super(STRINGS.errors.notAvailable);
    this.name = "NotAvailableError";
  }
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && value in ERROR_CODES;
}

/** Turns a non-2xx response into a TrustTagError (or NotAvailableError for a bare 404). */
async function toError(response: Response): Promise<Error> {
  const body: unknown = await response.json().catch(() => null);
  const error =
    body && typeof body === "object" && "error" in body
      ? (body as { error: { code?: unknown; message?: unknown } }).error
      : null;
  if (error && isErrorCode(error.code)) {
    const message =
      typeof error.message === "string"
        ? error.message
        : STRINGS.errors.unexpected;
    return new TrustTagError(error.code, message);
  }
  if (response.status === 404) return new NotAvailableError();
  return new TrustTagError("INTERNAL", STRINGS.errors.unexpected);
}

async function request<T>(
  path: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  init?: { method?: "GET" | "POST"; body?: unknown },
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init?.method ?? "GET",
      headers:
        init?.body === undefined
          ? undefined
          : { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new TrustTagError("INTERNAL", STRINGS.errors.serverDown);
  }
  if (!response.ok) throw await toError(response);
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    throw new TrustTagError("INTERNAL", STRINGS.errors.badResponse);
  }
  return parsed.data;
}

const enc = encodeURIComponent;

/** GET /health: which modes the server runs in. */
export function getHealth(): Promise<HealthResponse> {
  return request("/health", HealthResponse);
}

/** POST /sellers: signs a seller up (also registers them on Midnight). */
export function createSeller(input: CreateSellerInput): Promise<Seller> {
  return request("/sellers", Seller, { method: "POST", body: input });
}

/** GET /sellers/:slug: a seller's public profile. */
export function getSeller(slug: string): Promise<Seller> {
  return request(`/sellers/${enc(slug)}`, Seller);
}

/** GET /sellers/:slug/trust: the numbers the trust page, widget and link preview show. */
export function getTrustSummary(slug: string): Promise<TrustSummary> {
  return request(`/sellers/${enc(slug)}/trust`, TrustSummary);
}

/** GET /sellers/:slug/reviews: one page of reviews, newest first. */
export function listReviews(
  slug: string,
  options: { limit?: number; cursor?: string | null } = {},
): Promise<ReviewPage> {
  const query = new URLSearchParams({ limit: String(options.limit ?? 20) });
  if (options.cursor) query.set("cursor", options.cursor);
  return request(`/sellers/${enc(slug)}/reviews?${query}`, ReviewPage);
}

/** POST /sellers/:slug/reviews/:reviewId/reply: the seller's one public reply. */
export function replyToReview(
  slug: string,
  reviewId: string,
  text: string,
): Promise<Review> {
  return request(
    `/sellers/${enc(slug)}/reviews/${enc(reviewId)}/reply`,
    Review,
    {
      method: "POST",
      body: { text },
    },
  );
}

/** URL of GET /sellers/:slug/badge.svg (an image, so no fetch helper). */
export function badgeUrl(slug: string): string {
  return `${API_URL}/sellers/${enc(slug)}/badge.svg`;
}

/** POST /orders: the seller records an order before handing it to the courier. */
export function createOrder(input: CreateOrderInput): Promise<Order> {
  return request("/orders", Order, { method: "POST", body: input });
}

/** GET /orders?sellerSlug=: the seller's orders, newest first. */
export function listOrders(sellerSlug: string): Promise<Order[]> {
  return request(`/orders?sellerSlug=${enc(sellerSlug)}`, z.array(Order));
}

/** GET /courier/parcels: parcels waiting for delivery (buyer phone masked). */
export function listParcels(): Promise<Order[]> {
  return request("/courier/parcels", z.array(Order));
}

/** POST /courier/deliveries: the rider confirms a delivery; the buyer gets the review SMS. */
export function confirmDelivery(
  input: ConfirmDeliveryInput,
): Promise<ConfirmDeliveryResponse> {
  return request("/courier/deliveries", ConfirmDeliveryResponse, {
    method: "POST",
    body: input,
  });
}

/** GET /dev/sms: the demo phone inbox (only when the server runs with MOCK_SMS=true). */
export function listSms(): Promise<MockSms[]> {
  return request("/dev/sms", z.array(MockSms));
}

/** POST /reviews: saves the review text after Midnight accepted the proof. */
export function createReview(input: CreateReviewInput): Promise<Review> {
  return request("/reviews", Review, { method: "POST", body: input });
}

/** Plain-words message for any error thrown by these helpers. */
export function errorMessage(error: unknown): string {
  if (error instanceof TrustTagError || error instanceof NotAvailableError) {
    return error.message;
  }
  return STRINGS.errors.unexpected;
}
