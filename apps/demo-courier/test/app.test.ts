import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { createCourierApp } from "../src/app.js";
import { parseSettings } from "../src/env.js";
import type { Parcel } from "../src/parcels.js";
import { closeAll, listen, send, startStub } from "./helpers.js";

const BOOKING = {
  sellerSlug: "nimmis-batiks",
  shopName: "Nimmi's Batiks",
  externalOrderId: "NB-1234",
  item: "Lotus pond shirt",
};

/** Starts the courier against the given TrustTag API. */
function startCourier(apiUrl: string): Promise<string> {
  const settings = { ...parseSettings({}), apiUrl };
  return listen(createCourierApp(settings, pino({ level: "silent" })));
}

/** The parcels on the route. */
async function parcelsOf(courier: string): Promise<Parcel[]> {
  return (await (await fetch(`${courier}/parcels`)).json()).items;
}

afterEach(closeAll);

describe("demo courier", () => {
  it("serves the dispatch page with a link to the shop's address", async () => {
    const courier = await startCourier("http://localhost:1");
    const html = await (await fetch(courier)).text();
    expect(html).toContain('href="http://localhost:3001"');
    expect(html).not.toContain("{{SHOP_URL}}");
  });

  it("books a parcel once, even if the shop retries", async () => {
    const courier = await startCourier("http://localhost:1");
    await send(`${courier}/parcels`, "POST", BOOKING);
    await send(`${courier}/parcels`, "POST", BOOKING);
    const parcels = await parcelsOf(courier);
    expect(parcels).toHaveLength(1);
    expect(parcels[0]).toMatchObject({ ...BOOKING, status: "in_transit" });
  });

  it("sends TrustTag's delivery webhook and never returns the buyer's SMS", async () => {
    const trustTag = await startStub(200, { sms: { body: "#pass=secret" } });
    const courier = await startCourier(trustTag.url);
    const booked = await send(`${courier}/parcels`, "POST", BOOKING);
    const { id } = (await booked.json()) as Parcel;

    const res = await send(`${courier}/parcels/${id}/deliver`, "POST");

    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("pass");
    expect(trustTag.received).toEqual([
      {
        path: "/integrations/delivery-events",
        body: {
          sellerSlug: BOOKING.sellerSlug,
          externalOrderId: BOOKING.externalOrderId,
          courierId: "mock-courier-1",
          deliveredAt: expect.any(String),
        },
      },
    ]);
    expect((await parcelsOf(courier))[0]?.status).toBe("delivered");
  });

  it("keeps the parcel in transit when TrustTag fails, so the rider can retry", async () => {
    const trustTag = await startStub(503, {
      error: { code: "CHAIN_UNAVAILABLE", message: "Try again." },
    });
    const courier = await startCourier(trustTag.url);
    const booked = await send(`${courier}/parcels`, "POST", BOOKING);
    const { id } = (await booked.json()) as Parcel;

    const res = await send(`${courier}/parcels/${id}/deliver`, "POST");

    expect(res.status).toBe(503);
    expect((await res.json()).error.message).toBe("Try again.");
    expect((await parcelsOf(courier))[0]?.status).toBe("in_transit");
  });

  it("rejects a bad booking and an unknown parcel, and clears the route", async () => {
    const courier = await startCourier("http://localhost:1");
    const bad = await send(`${courier}/parcels`, "POST", { item: "Saree" });
    expect(bad.status).toBe(400);
    const unknown = await send(`${courier}/parcels/nope/deliver`, "POST");
    expect(unknown.status).toBe(404);
    await send(`${courier}/parcels`, "POST", BOOKING);
    await send(`${courier}/parcels`, "DELETE");
    expect(await parcelsOf(courier)).toEqual([]);
  });
});
