/**
 * Simple fraud flags shown on the trust page (apps/server/README.md → Important behaviour):
 * same address on 3+ orders, same buyer phone on 3+ orders, 10+ orders within one hour.
 * Values are normalised before comparing; nothing here is stored or returned except counts.
 */
import { FRAUD_THRESHOLDS, type FraudFlag } from "@trusttag/shared";

const HOUR_MS = 60 * 60 * 1000;

/** The order fields the checks need. */
export interface FraudOrderInput {
  buyerPhone: string;
  deliveryAddress: string;
  createdAt: Date;
}

/** "+94 77 123 4567" and "077-1234567" both become "0771234567". */
export function normalisePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("94") && digits.length === 11
    ? `0${digits.slice(2)}`
    : digits;
}

/** Lowercase, punctuation removed, spaces collapsed. */
export function normaliseAddress(address: string): string {
  return address
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function largestGroup(values: string[]): number {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return Math.max(0, ...counts.values());
}

/** Most orders that fall inside any one-hour window. */
function largestHourlyBurst(dates: Date[]): number {
  const times = dates.map((d) => d.getTime()).sort((a, b) => a - b);
  let best = 0;
  let start = 0;
  for (let end = 0; end < times.length; end += 1) {
    while ((times[end] ?? 0) - (times[start] ?? 0) >= HOUR_MS) start += 1;
    best = Math.max(best, end - start + 1);
  }
  return best;
}

/** Works out a seller's fraud flags from their orders. */
export function computeFraudFlags(
  orders: readonly FraudOrderInput[],
): FraudFlag[] {
  const flags: FraudFlag[] = [];
  const sameAddress = largestGroup(
    orders.map((o) => normaliseAddress(o.deliveryAddress)),
  );
  if (sameAddress >= FRAUD_THRESHOLDS.repeatedAddress) {
    flags.push({
      code: "REPEATED_ADDRESS",
      message: `${sameAddress} orders were delivered to the same address.`,
      count: sameAddress,
    });
  }
  const samePhone = largestGroup(
    orders.map((o) => normalisePhone(o.buyerPhone)),
  );
  if (samePhone >= FRAUD_THRESHOLDS.repeatedPhone) {
    flags.push({
      code: "REPEATED_PHONE",
      message: `${samePhone} orders went to the same buyer phone number.`,
      count: samePhone,
    });
  }
  const burst = largestHourlyBurst(orders.map((o) => o.createdAt));
  if (burst >= FRAUD_THRESHOLDS.burstOrdersPerHour) {
    flags.push({
      code: "BURST_OF_ORDERS",
      message: `${burst} orders were created within one hour.`,
      count: burst,
    });
  }
  return flags;
}
