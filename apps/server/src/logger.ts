/** pino logger that redacts buyer data and review pass secrets. */
import { pino, type DestinationStream, type Logger } from "pino";

const SENSITIVE_KEYS = [
  "buyerPhone",
  "deliveryAddress",
  "phone",
  "secret",
  "pass",
] as const;

/** Redacted at the top level, one level deep, and inside any request body. */
export const REDACT_PATHS: string[] = [
  ...SENSITIVE_KEYS,
  ...SENSITIVE_KEYS.map((key) => `*.${key}`),
  ...SENSITIVE_KEYS.map((key) => `*.body.${key}`),
  "body.secret",
  "req.body",
];

export type { Logger };

/** Creates the server logger. Pass a destination in tests to capture output. */
export function createLogger(
  options: { level?: string; destination?: DestinationStream } = {},
): Logger {
  return pino(
    {
      level: options.level ?? "info",
      redact: { paths: REDACT_PATHS, censor: "[redacted]" },
    },
    options.destination,
  );
}
