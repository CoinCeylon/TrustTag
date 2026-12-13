/** Starts the TrustTag API on SERVER_PORT. */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { parseEnv } from "./env.js";
import { createLogger } from "./logger.js";

// src/ and dist/ both sit two levels below the repo root's .env.
const ROOT_ENV = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.env",
);

/** Loads the root .env (if present), validates it and starts listening. */
function main(): void {
  if (existsSync(ROOT_ENV)) process.loadEnvFile(ROOT_ENV);
  const logger = createLogger();

  let env;
  try {
    env = parseEnv(process.env);
  } catch (err) {
    logger.fatal((err as Error).message);
    process.exit(1);
  }

  // TODO(p4): take the mode from chains.ts once @trusttag/midnight-client is on main.
  // Same rule as P2's createMidnightClient: mock only when USE_MOCK_MIDNIGHT=true.
  const midnightMode = env.USE_MOCK_MIDNIGHT ? "mock" : "real";

  const app = createApp({ env, logger, midnightMode });
  app.listen(env.SERVER_PORT, () => {
    logger.info(
      { port: env.SERVER_PORT, midnight: midnightMode, cardano: "disabled" },
      `TrustTag API on http://localhost:${env.SERVER_PORT}/api`,
    );
  });
}

main();
