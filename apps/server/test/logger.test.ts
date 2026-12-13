import { describe, expect, it } from "vitest";
import { captureLogger } from "./helpers.js";

const SECRET = "ab".repeat(32);
const PHONE = "0771234567";
const ADDRESS = "12 Temple Road, Kandy";

describe("logger redaction", () => {
  it("redacts buyer data and secrets at the top level", () => {
    const { logger, lines } = captureLogger();
    logger.info({
      buyerPhone: PHONE,
      deliveryAddress: ADDRESS,
      phone: PHONE,
      secret: SECRET,
      pass: SECRET,
    });
    const out = lines.join("");
    for (const value of [SECRET, PHONE, ADDRESS])
      expect(out).not.toContain(value);
    expect(out).toContain("[redacted]");
  });

  it("redacts them one level deep and inside a request body", () => {
    const { logger, lines } = captureLogger();
    logger.info({ order: { buyerPhone: PHONE, deliveryAddress: ADDRESS } });
    logger.info({ body: { secret: SECRET } });
    logger.info({ req: { body: { sellerKey: "x", secret: SECRET } } });
    const out = lines.join("");
    for (const value of [SECRET, PHONE, ADDRESS])
      expect(out).not.toContain(value);
  });

  it("keeps fields that are not sensitive", () => {
    const { logger, lines } = captureLogger();
    logger.info({ sellerSlug: "nimmis-batiks" }, "hello");
    expect(lines.join("")).toContain("nimmis-batiks");
  });
});
