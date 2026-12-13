/** Mock courier: GET /courier/parcels and POST /courier/deliveries (INTERFACES §6). */
import { Router } from "express";
import { ConfirmDeliveryInput, TrustTagError } from "@trusttag/shared";
import {
  confirmDelivery,
  isKnownCourier,
  listParcels,
  type RelayDeps,
} from "../services/relay.js";
import { asyncHandler } from "./async-handler.js";

/** Creates the courier routes. */
export function courierRouter(deps: RelayDeps): Router {
  const router = Router();

  router.get(
    "/courier/parcels",
    asyncHandler(async (_req, res) => {
      res.json(await listParcels(deps.prisma));
    }),
  );

  router.post(
    "/courier/deliveries",
    asyncHandler(async (req, res) => {
      // A well-formed but unknown courier ID is 403 UNKNOWN_COURIER (§7), not a validation error.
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
      const input = ConfirmDeliveryInput.parse(req.body);
      res.json(await confirmDelivery(deps, input));
    }),
  );

  return router;
}
