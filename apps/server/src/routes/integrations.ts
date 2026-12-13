/** Webhooks for shops and couriers: POST /integrations/orders and /integrations/delivery-events (v1.2). */
import { Router } from "express";
import { DeliveryEvent, OrderEvent, TrustTagError } from "@trusttag/shared";
import {
  handleDeliveryEvent,
  ingestOrderEvent,
} from "../services/integrations.js";
import { isKnownCourier, type RelayDeps } from "../services/relay.js";
import { asyncHandler } from "./async-handler.js";

/** Creates the webhook routes. */
export function integrationsRouter(deps: RelayDeps): Router {
  const router = Router();

  router.post(
    "/integrations/orders",
    asyncHandler(async (req, res) => {
      const event = OrderEvent.parse(req.body);
      const { order, created } = await ingestOrderEvent(deps, event);
      res.status(created ? 201 : 200).json(order);
    }),
  );

  router.post(
    "/integrations/delivery-events",
    asyncHandler(async (req, res) => {
      // A well-formed but unknown courier ID is 403 UNKNOWN_COURIER, as on /courier/deliveries.
      const courierId: unknown = (
        req.body as { courierId?: unknown } | undefined
      )?.courierId;
      if (
        typeof courierId === "string" &&
        courierId !== "" &&
        !isKnownCourier(courierId)
      ) {
        throw new TrustTagError(
          "UNKNOWN_COURIER",
          "This courier is not a TrustTag partner.",
        );
      }
      const event = DeliveryEvent.parse(req.body);
      res.json(await handleDeliveryEvent(deps, event));
    }),
  );

  return router;
}
