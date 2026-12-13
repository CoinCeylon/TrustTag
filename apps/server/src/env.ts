/** Reads and validates the server's environment with zod (docs/INTERFACES.md §9). */
import { z } from "zod";

/** "true" / "false" string → boolean; anything else fails validation. */
const booleanString = (defaultValue: "true" | "false") =>
  z
    .enum(["true", "false"], {
      errorMap: () => ({ message: 'must be "true" or "false"' }),
    })
    .default(defaultValue)
    .transform((value) => value === "true");

const EnvSchema = z.object({
  WEB_BASE_URL: z
    .string()
    .url({ message: "must be a URL" })
    .default("http://localhost:3000"),
  SERVER_PORT: z.coerce
    .number({ invalid_type_error: "must be a number" })
    .int({ message: "must be a whole number" })
    .min(1, { message: "must be 1-65535" })
    .max(65535, { message: "must be 1-65535" })
    .default(4000),
  DATABASE_URL: z
    .string()
    .min(1, { message: "must not be empty" })
    .default("file:./dev.db"),
  USE_MOCK_MIDNIGHT: booleanString("false"),
  ENABLE_CARDANO: booleanString("false").refine((enabled) => !enabled, {
    message:
      "must be false: the Cardano client is not built in interfaces v1.1",
  }),
  MOCK_SMS: booleanString("false"),
});

/** The validated server configuration. */
export type ServerEnv = z.infer<typeof EnvSchema>;

/** Treats empty strings as "not set", so `NAME=` in .env falls back to the default. */
function dropEmpty(raw: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value !== undefined && value !== "") result[key] = value;
  }
  return result;
}

/**
 * Validates the environment. Throws one Error listing every bad variable by name
 * (never by value, so a misplaced secret can't leak into the message).
 */
export function parseEnv(raw: NodeJS.ProcessEnv): ServerEnv {
  const result = EnvSchema.safeParse(dropEmpty(raw));
  if (result.success) return result.data;
  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(
    `Invalid server environment. Fix these in .env (see .env.example):\n${problems}`,
  );
}
