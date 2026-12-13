import { describe, expect, it } from "vitest";
import { timedProofs } from "../src/real/providers.js";

describe("timedProofs", () => {
  it("logs only how long proveTx took, and passes everything else through", async () => {
    const logged: unknown[] = [];
    const logger = { info: (obj: unknown) => logged.push(obj) };
    const provider = {
      supportedEras: ["v9"],
      async proveTx(input: string) {
        return `proved ${input}`;
      },
    };
    const timed = timedProofs(provider, logger as never);
    expect(timed.supportedEras).toEqual(["v9"]);
    expect(await timed.proveTx("tx-with-private-data")).toBe(
      "proved tx-with-private-data",
    );
    expect(logged).toEqual([{ proofMs: expect.any(Number) }]);
    expect(JSON.stringify(logged)).not.toContain("private");
    expect(timedProofs(provider)).toBe(provider);
  });
});
