import { ServerSubmitReviewInput } from "@trusttag/shared";
import { createMockMidnightClient } from "../src/mock/mock-client.js";
import type { MockLedger } from "../src/mock/mock-ledger.js";

/** Base URL the fake server answers on. */
export const API = "http://test.local/api";

/** A fake fetch that behaves like P4's two routes, backed by a mock ledger. */
export function fakeServer(ledger: MockLedger): typeof fetch {
  const client = createMockMidnightClient(ledger);
  return async (url, init) => {
    const path = String(url).replace(API, "");
    if (path === "/midnight/submit-review" && init?.method === "POST") {
      const body = ServerSubmitReviewInput.safeParse(
        JSON.parse(String(init.body)),
      );
      if (!body.success) {
        return Response.json(
          { error: { code: "VALIDATION_FAILED", message: "Bad body." } },
          { status: 400 },
        );
      }
      return Response.json(await client.submitReviewServerSide(body.data));
    }
    if (path === "/dev/midnight-ledger") {
      return Response.json(ledger.snapshot());
    }
    return Response.json(
      { error: { code: "SELLER_NOT_FOUND", message: "Not here." } },
      { status: 404 },
    );
  };
}
