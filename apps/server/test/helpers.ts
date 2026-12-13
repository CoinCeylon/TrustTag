/** Test helpers: a logger that captures its JSON lines, and default env. */
import { Writable } from "node:stream";
import { createLogger, type Logger } from "../src/logger.js";
import { parseEnv, type ServerEnv } from "../src/env.js";

/** A logger whose output is kept in `lines` (raw JSON strings). */
export function captureLogger(): { logger: Logger; lines: string[] } {
  const lines: string[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(chunk.toString());
      callback();
    },
  });
  return { logger: createLogger({ level: "debug", destination }), lines };
}

/** Env for tests: mocks on, defaults for everything else. */
export function testEnv(overrides: NodeJS.ProcessEnv = {}): ServerEnv {
  return parseEnv({
    USE_MOCK_MIDNIGHT: "true",
    MOCK_SMS: "true",
    ...overrides,
  });
}
