/** Loads the repo-root .env into process.env (shell variables win). */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Path of the repo-root .env: src/, dist/ and scripts/ all sit two levels below the root. */
export const ROOT_ENV_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../.env",
);

/** Loads the root .env if it exists. Values already in process.env are kept. */
export function loadRootEnv(): void {
  if (existsSync(ROOT_ENV_PATH)) process.loadEnvFile(ROOT_ENV_PATH);
}
