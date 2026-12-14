/** Settings of the demo courier. Reads only variables that are already in .env.example. */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Port of the demo courier's website. */
export const COURIER_PORT = 3002;
/** Port of the demo shop's website (apps/demo-shop). */
export const SHOP_PORT = 3001;

const DEFAULT_API_URL = "http://localhost:4000/api";
const DEFAULT_WEB_URL = "http://localhost:3000";
const ROOT_ENV_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.env",
);

/** Where the other systems are. */
export interface CourierSettings {
  /** TrustTag's API; the courier's server sends its delivery webhook here. */
  apiUrl: string;
  /** The shop's website, as seen from the browser. */
  shopPageUrl: string;
}

/** Loads the root .env if it exists. Values already in process.env are kept. */
export function loadRootEnv(): void {
  if (existsSync(ROOT_ENV_PATH)) process.loadEnvFile(ROOT_ENV_PATH);
}

/** Reads the settings; the shop page is on the same host as TrustTag's website. */
export function parseSettings(env: NodeJS.ProcessEnv): CourierSettings {
  const webUrl = new URL(env.WEB_BASE_URL || DEFAULT_WEB_URL);
  return {
    apiUrl: (env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, ""),
    shopPageUrl: `${webUrl.protocol}//${webUrl.hostname}:${SHOP_PORT}`,
  };
}
