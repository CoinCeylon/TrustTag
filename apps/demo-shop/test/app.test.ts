import { pino } from "pino";
import { afterEach, describe, expect, it } from "vitest";
import { createShopApp } from "../src/app.js";
import { parseSettings } from "../src/env.js";
import { closeAll, listen, send, startStub } from "./helpers.js";

const ORDER = {
  sellerSlug: "nimmis-batiks",
  item: "Lotus pond shirt",
  priceLkr: 3200,
  buyerPhone: "0771234567",
  deliveryAddress: "12 Temple Road, Kandy",
};

/** Starts the shop against the given TrustTag and courier systems. */
function startShop(apiUrl: string, courierApiUrl: string): Promise<string> {
  const settings = { ...parseSettings({}), apiUrl, courierApiUrl };
  return listen(createShopApp(settings, pino({ level: "silent" })));
}

afterEach(closeAll);

describe("parseSettings", () => {
  it("puts the courier on its own port of TrustTag's host", () => {
    const settings = parseSettings({
      WEB_BASE_URL: "http://192.168.1.5:3000/",
      NEXT_PUBLIC_API_URL: "http://192.168.1.5:4000/api/",
    });
    expect(settings.webUrl).toBe("http://192.168.1.5:3000");
    expect(settings.courierPageUrl).toBe("http://192.168.1.5:3002");
    expect(settings.apiUrl).toBe("http://192.168.1.5:4000/api");
  });
});

describe("demo shop", () => {
  it("serves the page with TrustTag's widget from TrustTag's address", async () => {
    const shop = await startShop("http://localhost:1", "http://localhost:1");
    const html = await (await fetch(shop)).text();
    expect(html).toContain('src="http://localhost:3000/widget.js"');
    expect(html).toContain('href="http://localhost:3002"');
    expect(html).not.toContain("{{TRUSTTAG_URL}}");
    expect(html).not.toContain("{{COURIER_URL}}");
  });

  it("sends the order to TrustTag and the parcel, without buyer data, to the courier", async () => {
    const trustTag = await startStub(201, {});
    const courier = await startStub(201, {});
    const shop = await startShop(trustTag.url, courier.url);

    const res = await send(`${shop}/orders`, "POST", ORDER);

    expect(res.status).toBe(201);
    const { orderNumber, courierNotified } = await res.json();
    expect(orderNumber).toMatch(/^NB-\d{4}$/);
    expect(courierNotified).toBe(true);
    expect(trustTag.received).toEqual([
      {
        path: "/integrations/orders",
        body: { ...ORDER, externalOrderId: orderNumber },
      },
    ]);
    expect(courier.received).toEqual([
      {
        path: "/parcels",
        body: {
          sellerSlug: ORDER.sellerSlug,
          shopName: "Nimmi's Batiks",
          externalOrderId: orderNumber,
          item: ORDER.item,
        },
      },
    ]);
  });

  it("passes on TrustTag's error and books no parcel", async () => {
    const trustTag = await startStub(404, {
      error: { code: "SELLER_NOT_FOUND", message: "No such seller." },
    });
    const courier = await startStub(201, {});
    const shop = await startShop(trustTag.url, courier.url);

    const res = await send(`${shop}/orders`, "POST", ORDER);

    expect(res.status).toBe(404);
    expect((await res.json()).error.message).toBe("No such seller.");
    expect(courier.received).toEqual([]);
  });

  it("keeps the order when the courier's system is down", async () => {
    const trustTag = await startStub(201, {});
    const shop = await startShop(trustTag.url, "http://localhost:1");
    const res = await send(`${shop}/orders`, "POST", ORDER);
    expect(res.status).toBe(201);
    expect((await res.json()).courierNotified).toBe(false);
  });

  it("rejects an incomplete order", async () => {
    const trustTag = await startStub(201, {});
    const shop = await startShop(trustTag.url, "http://localhost:1");
    const res = await send(`${shop}/orders`, "POST", { item: "Saree" });
    expect(res.status).toBe(400);
    expect(trustTag.received).toEqual([]);
  });
});
