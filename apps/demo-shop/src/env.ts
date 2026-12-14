/** Settings of the demo shop. Reads only variables that are already in .env.example. */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Port of the demo shop's website. */
export const SHOP_PORT = 3001;
/** Port of the demo courier's website (apps/demo-courier). */
export const COURIER_PORT = 3002;

const DEFAULT_API_URL = "http://localhost:4000/api";
const DEFAULT_WEB_URL = "http://localhost:3000";
const ROOT_ENV_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.env",
);

/** Where the other systems are. */
export interface ShopSettings {
  /** TrustTag's API; the shop's server sends its order webhook here. */
  apiUrl: string;
  /** TrustTag's website, as seen from the browser (widget and links). */
  webUrl: string;
  /** The courier's website, as seen from the browser. */
  courierPageUrl: string;
  /** The courier's system, as seen from this server. */
  courierApiUrl: string;
}

/** Loads the root .env if it exists. Values already in process.env are kept. */
export function loadRootEnv(): void {
  if (existsSync(ROOT_ENV_PATH)) process.loadEnvFile(ROOT_ENV_PATH);
}

/** Reads the settings; the courier page is on the same host as TrustTag's website. */
export function parseSettings(env: NodeJS.ProcessEnv): ShopSettings {
  const webUrl = new URL(env.WEB_BASE_URL || DEFAULT_WEB_URL);
  return {
    apiUrl: (env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL).replace(/\/+$/, ""),
    webUrl: webUrl.origin,
    courierPageUrl: `${webUrl.protocol}//${webUrl.hostname}:${COURIER_PORT}`,
    courierApiUrl: `http://localhost:${COURIER_PORT}`,
  };
}
