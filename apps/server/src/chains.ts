/** Creates the Midnight client once per process. No Cardano client in interfaces v1.1. */
import {
  createMidnightClient,
  type MidnightClient,
} from "@trusttag/midnight-client";
import { TrustTagError } from "@trusttag/shared";
import type { Logger } from "./logger.js";

export type { MidnightClient };

/** The chain clients the server uses. */
export interface Chains {
  /**
   * Operator client. It is also the reader (MidnightClient extends MidnightReader):
   * in mock mode the separate reader would call this server over HTTP, so we never use it here.
   */
  midnight: MidnightClient;
}

/** Longest a chain call may take before the request fails with CHAIN_UNAVAILABLE. */
export const CHAIN_TIMEOUT_MS = 120_000;

/** Creates the chain clients from the raw environment (mode from USE_MOCK_MIDNIGHT). */
export function createChains(env: NodeJS.ProcessEnv): Chains {
  return { midnight: createMidnightClient(env) };
}

/**
 * Runs one chain call with a time limit. A TrustTagError from the client passes through;
 * a timeout or any other failure becomes CHAIN_UNAVAILABLE (safe to retry).
 */
export async function chainCall<T>(
  what: string,
  call: () => Promise<T>,
  options: { logger: Logger; timeoutMs?: number },
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? CHAIN_TIMEOUT_MS;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timed out after ${timeoutMs} ms`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([call(), timeout]);
  } catch (err) {
    if (err instanceof TrustTagError) throw err;
    const reason = err instanceof Error ? err.message : String(err);
    options.logger.warn(
      { chain: "midnight", call: what, reason },
      "chain call failed",
    );
    throw new TrustTagError(
      "CHAIN_UNAVAILABLE",
      "Midnight is not reachable right now. Please try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}
