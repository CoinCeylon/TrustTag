/** Starts the TrustTag API on SERVER_PORT. */
import { createApp } from "./app.js";
import { createChains } from "./chains.js";
import { createPrisma } from "./db.js";
import { loadRootEnv } from "./load-env.js";
import { createLogger } from "./logger.js";
import { registerSellersOnMockLedger } from "./services/sellers.js";
import { parseEnv } from "./env.js";

/** Loads the root .env, validates it, connects chains and database, then listens. */
async function main(): Promise<void> {
  loadRootEnv();
  const logger = createLogger();

  let env;
  try {
    env = parseEnv(process.env);
  } catch (err) {
    logger.fatal((err as Error).message);
    process.exit(1);
  }

  const { midnight } = createChains(process.env);
  const prisma = createPrisma(env.DATABASE_URL);
  await registerSellersOnMockLedger({ prisma, midnight, logger });

  const app = createApp({ env, logger, prisma, midnight });
  app.listen(env.SERVER_PORT, () => {
    logger.info(
      { port: env.SERVER_PORT, midnight: midnight.mode, cardano: "disabled" },
      `TrustTag API on http://localhost:${env.SERVER_PORT}/api`,
    );
  });
}

main().catch((err: unknown) => {
  createLogger().fatal(
    { reason: err instanceof Error ? err.message : String(err) },
    "server failed to start",
  );
  process.exit(1);
});
