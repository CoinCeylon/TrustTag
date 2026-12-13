"use client";

/**
 * The only core file that touches P3's optional Cardano anchor UI (src/optional). Both slots
 * render nothing unless NEXT_PUBLIC_ENABLE_ANCHOR=true. To remove the anchor completely,
 * delete src/optional and make these two functions return null.
 */
import { sellerKeyFromSlug, type Review } from "@trusttag/shared";
import { AnchoredBanner, AnchoredReviewTag } from "@/optional";

/** Trust-page banner: "Anchored on Cardano" (optional). */
export function AnchorBannerSlot() {
  return <AnchoredBanner />;
}

/** Per-review "Anchored on Cardano" tag (optional). */
export function ReviewAnchorSlot({ review }: { review: Review }) {
  return (
    <AnchoredReviewTag
      entry={{
        sellerKey: sellerKeyFromSlug(review.sellerSlug),
        nullifier: review.nullifier,
        reviewHash: review.reviewHash,
        rating: review.rating,
      }}
    />
  );
}
