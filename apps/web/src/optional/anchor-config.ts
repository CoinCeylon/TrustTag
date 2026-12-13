/**
 * Feature switch and endpoint config for the optional Cardano anchor UI.
 * Everything in apps/web/src/optional renders nothing when isAnchorEnabled() is false.
 */

/** Default local URL of apps/anchor's optional read-only HTTP proof API. */
export const DEFAULT_ANCHOR_API_URL = 'http://localhost:4100';

/** Minimal env map readable in both Next.js browser bundles and Node tests. */
export interface PublicAnchorEnv {
  NEXT_PUBLIC_ENABLE_ANCHOR?: string;
  NEXT_PUBLIC_ENABLE_CARDANO?: string;
  NEXT_PUBLIC_ANCHOR_API_URL?: string;
}

function readDefaultEnv(): PublicAnchorEnv {
  if (typeof process === 'undefined' || !process.env) return {};
  return {
    NEXT_PUBLIC_ENABLE_ANCHOR: process.env.NEXT_PUBLIC_ENABLE_ANCHOR,
    NEXT_PUBLIC_ENABLE_CARDANO: process.env.NEXT_PUBLIC_ENABLE_CARDANO,
    NEXT_PUBLIC_ANCHOR_API_URL: process.env.NEXT_PUBLIC_ANCHOR_API_URL,
  };
}

/**
 * True only when the optional Cardano anchor UI is explicitly enabled.
 * Defaults to false so the core product shows zero Cardano UI when the switch is off.
 */
export function isAnchorEnabled(env: PublicAnchorEnv = readDefaultEnv()): boolean {
  if (env.NEXT_PUBLIC_ENABLE_ANCHOR !== undefined) {
    return env.NEXT_PUBLIC_ENABLE_ANCHOR === 'true';
  }
  return env.NEXT_PUBLIC_ENABLE_CARDANO === 'true';
}

/** Returns the base URL of the optional anchor HTTP API without a trailing slash. */
export function getAnchorApiUrl(env: PublicAnchorEnv = readDefaultEnv()): string {
  const raw = env.NEXT_PUBLIC_ANCHOR_API_URL ?? DEFAULT_ANCHOR_API_URL;
  return raw.replace(/\/+$/, '');
}
