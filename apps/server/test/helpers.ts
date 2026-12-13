/** Test helpers: capturing logger, env, a fresh database and the app on the mock ledger. */
import { randomUUID } from "node:crypto";
import { copyFileSync } from "node:fs";
import path from "node:path";
import { Writable } from "node:stream";
import { afterAll } from "vitest";
import type { Express } from "express";
import { createApp } from "../src/app.js";
import { createChains, type MidnightClient } from "../src/chains.js";
import { createPrisma, type PrismaClient } from "../src/db.js";
import { parseEnv, type ServerEnv } from "../src/env.js";
import { createLogger, type Logger } from "../src/logger.js";
import { TEMPLATE_DB, TEST_DB_DIR, sqliteUrl } from "./db-template.js";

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

/** The process-wide mock Midnight client (one shared mock ledger, like the real server). */
export function mockMidnight(): MidnightClient {
  return createChains({ USE_MOCK_MIDNIGHT: "true" }).midnight;
}

/** A Prisma client on a fresh copy of the empty template database. Disconnects after the file. */
export function freshPrisma(): PrismaClient {
  const file = path.join(TEST_DB_DIR, `${randomUUID()}.db`);
  copyFileSync(TEMPLATE_DB, file);
  const prisma = createPrisma(sqliteUrl(file));
  afterAll(() => prisma.$disconnect());
  return prisma;
}

/** Everything a route test needs. */
export interface TestApp {
  app: Express;
  prisma: PrismaClient;
  midnight: MidnightClient;
  lines: string[];
}

/** Builds the app on a fresh database and (by default) the mock Midnight client. */
export function makeTestApp(
  options: { midnight?: MidnightClient; chainTimeoutMs?: number } = {},
): TestApp {
  const { logger, lines } = captureLogger();
  const prisma = freshPrisma();
  const midnight = options.midnight ?? mockMidnight();
  const app = createApp({
    env: testEnv(),
    logger,
    prisma,
    midnight,
    chainTimeoutMs: options.chainTimeoutMs,
  });
  return { app, prisma, midnight, lines };
}
