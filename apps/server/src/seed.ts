/**
 * Demo data: the demo seller (INTERFACES §10) and two orders. Safe to run twice.
 * Run `pnpm --filter @trusttag/server db:push` first. With USE_MOCK_MIDNIGHT=false this
 * registers the seller on Midnight Preview (about 25 s).
 */
import { DEMO_SELLER } from "@trusttag/shared";
import { createChains } from "./chains.js";
import { createPrisma } from "./db.js";
import { parseEnv } from "./env.js";
import { loadRootEnv } from "./load-env.js";
import { createLogger } from "./logger.js";
import { createOrder } from "./services/orders.js";
import { createSeller } from "./services/sellers.js";

/** Made-up demo contact details: not real people. */
const DEMO_SELLER_PHONE = "0770000000";
const DEMO_ORDERS = [
  {
    item: "Batik saree",
    priceLkr: 6500,
    buyerPhone: "0771111111",
    deliveryAddress: "No. 1, Demo Lane, Colombo 03",
  },
  {
    item: "Batik sarong",
    priceLkr: 2500,
    buyerPhone: "0772222222",
    deliveryAddress: "No. 2, Demo Road, Kandy",
  },
];

/** Creates the demo seller and orders unless the seller already exists. */
async function seed(): Promise<void> {
  loadRootEnv();
  const env = parseEnv(process.env);
  const logger = createLogger();
  const prisma = createPrisma(env.DATABASE_URL);
  try {
    const existing = await prisma.seller.findUnique({
      where: { slug: DEMO_SELLER.slug },
    });
    if (existing) {
      logger.info(
        { sellerSlug: DEMO_SELLER.slug },
        "demo seller already exists; nothing to do",
      );
      return;
    }
    const { midnight } = createChains(process.env);
    await createSeller(
      { prisma, midnight, logger },
      { ...DEMO_SELLER, phone: DEMO_SELLER_PHONE },
    );
    for (const order of DEMO_ORDERS) {
      await createOrder(
        { prisma, logger },
        { sellerSlug: DEMO_SELLER.slug, ...order },
      );
    }
    logger.info(
      { sellerSlug: DEMO_SELLER.slug, orders: DEMO_ORDERS.length },
      "seeded",
    );
  } finally {
    await prisma.$disconnect();
  }
}

seed().catch((err: unknown) => {
  createLogger().fatal(
    { reason: err instanceof Error ? err.message : String(err) },
    "seed failed",
  );
  process.exit(1);
});
