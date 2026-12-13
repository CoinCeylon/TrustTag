"use client";

/** P3's "Verify independently" panel, given P2's browser reader (reads Midnight directly). */
import type { Review, TrustSummary } from "@trusttag/shared";
import { readSellerOnChain } from "@trusttag/midnight-client/browser";
import { VerifyPanel } from "@/components/verify-panel";

/** Client wrapper: functions can't be passed from the server page, so the reader is wired here. */
export function VerifySlot({
  summary,
  reviews,
}: {
  summary: TrustSummary;
  reviews: Review[];
}) {
  return (
    <VerifyPanel
      summary={summary}
      reviews={reviews}
      readSellerOnChain={readSellerOnChain}
    />
  );
}
