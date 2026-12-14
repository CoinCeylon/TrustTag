/** The courier's parcel list. In memory only (demo): a restart clears the route. */
import { randomUUID } from "node:crypto";
import { OrderEvent, TrustTagError } from "@trusttag/shared";

/** What a shop tells the courier about a parcel: no phone or address. */
const BookingInput = OrderEvent.pick({
  sellerSlug: true,
  externalOrderId: true,
  item: true,
});

/** One parcel on the rider's route. */
export interface Parcel {
  id: string;
  sellerSlug: string;
  shopName: string;
  externalOrderId: string;
  item: string;
  status: "in_transit" | "delivered";
}

/** Holds today's parcels, newest first. */
export class ParcelStore {
  private parcels: Parcel[] = [];

  /** All parcels, newest first. */
  list(): Parcel[] {
    return this.parcels;
  }

  /** Adds a shop's parcel, or returns the one already booked for that order (a retry). */
  book(body: unknown): Parcel {
    const input = BookingInput.safeParse(body);
    const shopName = (body as { shopName?: unknown } | undefined)?.shopName;
    if (!input.success || typeof shopName !== "string") {
      throw new TrustTagError("VALIDATION_FAILED", "Check the parcel details.");
    }
    const { sellerSlug, externalOrderId, item } = input.data;
    const known = this.parcels.find(
      (p) =>
        p.sellerSlug === sellerSlug && p.externalOrderId === externalOrderId,
    );
    if (known) return known;
    const parcel: Parcel = {
      id: randomUUID(),
      sellerSlug,
      shopName,
      externalOrderId,
      item,
      status: "in_transit",
    };
    this.parcels.unshift(parcel);
    return parcel;
  }

  /** Finds one parcel or throws ORDER_NOT_FOUND. */
  get(id: string): Parcel {
    const parcel = this.parcels.find((p) => p.id === id);
    if (!parcel) throw new TrustTagError("ORDER_NOT_FOUND", "No such parcel.");
    return parcel;
  }

  /** Empties the route. */
  clear(): void {
    this.parcels = [];
  }
}
