/** Fixed constants shared by every part. See docs/INTERFACES.md §10. */

export const PORTS = { web: 3000, server: 4000, proofServer: 6300 } as const;

/** Cardano transaction metadata label for TrustTag delivery receipts. */
export const CARDANO_METADATA_LABEL = 7373;

/** Couriers whose deliveries count as verified. */
export const COURIERS = [
  { id: "mock-courier-1", name: "Lanka Express (demo)" },
] as const;
export type CourierId = (typeof COURIERS)[number]["id"];

export const LIMITS = {
  reviewTextMin: 1,
  reviewTextMax: 1000,
  sellerNameMin: 2,
  sellerNameMax: 60,
  slugMin: 3,
  slugMax: 40,
  ratingMin: 1,
  ratingMax: 5,
} as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const DEMO_SELLER = {
  slug: "nimmis-batiks",
  name: "Nimmi's Batiks",
} as const;

/** Fraud flag thresholds used by the server. */
export const FRAUD_THRESHOLDS = {
  repeatedAddress: 3,
  repeatedPhone: 3,
  burstOrdersPerHour: 10,
} as const;
