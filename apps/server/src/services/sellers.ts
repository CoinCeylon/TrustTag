/** Seller sign-up, lookup and the mock-mode ledger sync. */
import {
  sellerKeyFromSlug,
  TrustTagError,
  type CreateSellerInput,
  type Seller,
} from "@trusttag/shared";
import type { Seller as SellerRow } from "@prisma/client";
import { chainCall, type MidnightClient } from "../chains.js";
import { isUniqueViolation, type PrismaClient } from "../db.js";
import type { Logger } from "../logger.js";

/** What the seller services need. */
export interface SellerDeps {
  prisma: PrismaClient;
  midnight: MidnightClient;
  logger: Logger;
  chainTimeoutMs?: number;
}

/** Public view of a seller (INTERFACES §2). Never includes the seller's phone. */
export function toSellerView(row: SellerRow): Seller {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    sellerKey: row.sellerKey,
    midnightRegistered: row.midnightRegistered,
  };
}

function slugTaken(): TrustTagError {
  return new TrustTagError("SLUG_TAKEN", "That shop link is already taken.");
}

/**
 * Registers the seller on Midnight first, then saves them. If Midnight fails, nothing is
 * saved and the seller can simply try again (registerSeller is idempotent).
 */
export async function createSeller(
  deps: SellerDeps,
  input: CreateSellerInput,
): Promise<Seller> {
  const existing = await deps.prisma.seller.findUnique({
    where: { slug: input.slug },
  });
  if (existing) throw slugTaken();

  const sellerKey = sellerKeyFromSlug(input.slug);
  await chainCall(
    "registerSeller",
    () => deps.midnight.registerSeller(sellerKey),
    {
      logger: deps.logger,
      timeoutMs: deps.chainTimeoutMs,
    },
  );

  try {
    const row = await deps.prisma.seller.create({
      data: {
        slug: input.slug,
        name: input.name,
        phone: input.phone,
        sellerKey,
        midnightRegistered: true,
      },
    });
    deps.logger.info({ sellerSlug: row.slug }, "seller created");
    return toSellerView(row);
  } catch (err) {
    if (isUniqueViolation(err)) throw slugTaken(); // lost a race for the same slug
    throw err;
  }
}

/** Finds a seller row by slug or throws SELLER_NOT_FOUND. */
export async function findSellerRow(
  prisma: PrismaClient,
  slug: string,
): Promise<SellerRow> {
  const row = await prisma.seller.findUnique({ where: { slug } });
  if (!row) {
    throw new TrustTagError("SELLER_NOT_FOUND", "No seller with that link.");
  }
  return row;
}

/**
 * Mock mode only: the mock ledger lives in memory and starts empty, so re-register every
 * seller in the database at startup (PR #28 review, point 3). Deliveries and reviews made
 * before the restart are not restored.
 */
export async function registerSellersOnMockLedger(
  deps: Pick<SellerDeps, "prisma" | "midnight" | "logger">,
): Promise<number> {
  if (deps.midnight.mode !== "mock") return 0;
  const sellers = await deps.prisma.seller.findMany({
    select: { sellerKey: true },
  });
  for (const seller of sellers) {
    await deps.midnight.registerSeller(seller.sellerKey);
  }
  deps.logger.info(
    { count: sellers.length },
    "sellers registered on the mock Midnight ledger",
  );
  return sellers.length;
}
