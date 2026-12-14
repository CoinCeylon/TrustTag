/** Starts the demo courier on COURIER_PORT. */
import { pino } from "pino";
import { createCourierApp } from "./app.js";
import { COURIER_PORT, loadRootEnv, parseSettings } from "./env.js";

loadRootEnv();
const logger = pino();
createCourierApp(parseSettings(process.env), logger).listen(
  COURIER_PORT,
  () => {
    logger.info(`Demo courier on http://localhost:${COURIER_PORT}`);
  },
);
