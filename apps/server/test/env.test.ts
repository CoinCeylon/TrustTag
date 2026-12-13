import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/env.js";

describe("parseEnv", () => {
  it("uses the local-dev defaults when nothing is set", () => {
    expect(parseEnv({})).toEqual({
      WEB_BASE_URL: "http://localhost:3000",
      SERVER_PORT: 4000,
      DATABASE_URL: "file:./dev.db",
      USE_MOCK_MIDNIGHT: false,
      ENABLE_CARDANO: false,
      MOCK_SMS: false,
    });
  });

  it("parses the .env.example values", () => {
    const env = parseEnv({
      WEB_BASE_URL: "http://localhost:3000",
      SERVER_PORT: "4100",
      USE_MOCK_MIDNIGHT: "true",
      ENABLE_CARDANO: "false",
      MOCK_SMS: "true",
    });
    expect(env.SERVER_PORT).toBe(4100);
    expect(env.USE_MOCK_MIDNIGHT).toBe(true);
    expect(env.MOCK_SMS).toBe(true);
  });

  it("treats empty values as not set", () => {
    expect(parseEnv({ SERVER_PORT: "", MOCK_SMS: "" }).SERVER_PORT).toBe(4000);
  });

  it("lists every bad variable by name in one error", () => {
    expect(() =>
      parseEnv({ SERVER_PORT: "abc", MOCK_SMS: "yes", WEB_BASE_URL: "nope" }),
    ).toThrow(/SERVER_PORT[\s\S]*WEB_BASE_URL|WEB_BASE_URL[\s\S]*SERVER_PORT/);
    expect(() => parseEnv({ MOCK_SMS: "yes" })).toThrow(
      /MOCK_SMS: must be "true" or "false"/,
    );
  });

  it("never echoes the bad value in the error", () => {
    expect(() => parseEnv({ MOCK_SMS: "s3cret-value" })).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining("s3cret-value"),
      }),
    );
  });

  it("refuses ENABLE_CARDANO=true (Cardano client not built in v1.1)", () => {
    expect(() => parseEnv({ ENABLE_CARDANO: "true" })).toThrow(
      /ENABLE_CARDANO/,
    );
  });
});
