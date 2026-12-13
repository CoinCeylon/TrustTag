/** Prisma client for the server's SQLite database. */
import { PrismaClient } from "@prisma/client";

export type { PrismaClient };

/** Creates a Prisma client for the given DATABASE_URL (relative paths are relative to prisma/). */
export function createPrisma(databaseUrl: string): PrismaClient {
  return new PrismaClient({ datasources: { db: { url: databaseUrl } } });
}

/** True if the error is Prisma's unique-constraint violation (P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: unknown }).code === "P2002"
  );
}
