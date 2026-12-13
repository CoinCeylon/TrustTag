/** Minimal structured logger for apps/anchor CLI processes (never logs secrets). */

/** Writes one info line to stdout. */
export function logInfo(message: string, details?: Record<string, unknown>): void {
  const line = details ? `${message} ${JSON.stringify(details)}` : message;
  process.stdout.write(`${line}\n`);
}

/** Writes one error line to stderr. */
export function logError(message: string, details?: Record<string, unknown>): void {
  const line = details ? `${message} ${JSON.stringify(details)}` : message;
  process.stderr.write(`${line}\n`);
}
