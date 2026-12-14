/** Starts the demo shop on SHOP_PORT. */
import { pino } from "pino";
import { createShopApp } from "./app.js";
import { loadRootEnv, parseSettings, SHOP_PORT } from "./env.js";

loadRootEnv();
const logger = pino();
createShopApp(parseSettings(process.env), logger).listen(SHOP_PORT, () => {
  logger.info(`Demo shop on http://localhost:${SHOP_PORT}`);
});
