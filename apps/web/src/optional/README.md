# Trust page verification & optional Cardano anchor slots (P3)

**Owner: P3 · Trust and Verification Lead.**

Two web pieces live here for P5 to plug into the trust page (`/s/[slug]`):

1. **Core product (`apps/web/src/components/verify-panel.tsx`):** the **"Verify independently"** panel. Reads Midnight directly in the visitor's browser, recounts verified deliveries, review count and average rating, and re-hashes every displayed review's text with `hashReview` from `@trusttag/shared`. Zero dependency on Cardano or the anchor.
2. **Optional anchor (`apps/web/src/optional/`):** `<AnchoredBanner />` and `<AnchoredReviewTag />`. Only render when `NEXT_PUBLIC_ENABLE_ANCHOR=true` (otherwise they return `null` and make zero network requests). Deleting `apps/web/src/optional/` leaves the core trust page working.

## Plugging into `/s/[slug]` (for P5)

```tsx
import { VerifyPanel } from '../components/verify-panel';
import { AnchoredBanner, AnchoredReviewTag } from '../optional';

// Inside the trust page:
<VerifyPanel
  summary={trustSummary}
  reviews={reviews}
  readSellerOnChain={readSellerOnChainFromMidnight} // P2's browser reader
/>

{/* Optional slot: disappears automatically when NEXT_PUBLIC_ENABLE_ANCHOR !== 'true' */}
<AnchoredBanner />

{/* Optional slot inside each review card (when Midnight nullifier is available): */}
<AnchoredReviewTag
  entry={{
    sellerKey: seller.sellerKey,
    nullifier: review.nullifier,
    reviewHash: review.reviewHash,
    rating: review.rating,
  }}
/>
```

## Environment variables (browser)

| Variable | Default | Meaning |
| --- | --- | --- |
| `NEXT_PUBLIC_ENABLE_ANCHOR` | `false` | Set to `true` to show `<AnchoredBanner />` and `<AnchoredReviewTag />` |
| `NEXT_PUBLIC_ANCHOR_API_URL` | `http://localhost:4100` | URL of `apps/anchor`'s optional read-only HTTP proof API |

## Privacy & trust checklist (for the "Why you can trust it" pitch step)

- **Don't trust our server:** tapping **Verify independently** checks the seller's counts and every review's text directly against Midnight from the visitor's browser. If our server edits a single character of a review or inflates delivery numbers, the panel immediately flags a mismatch.
- **No buyer data exposed:** neither the Verify panel nor the Cardano anchor ever touches buyer names, phones, addresses, or review pass secrets.
- **Independent second witness (optional):** when enabled, `<AnchoredReviewTag />` verifies the review's Merkle inclusion proof locally in the browser against the hourly fingerprint stored on Cardano Preprod (`label 7374`), linking straight to `preprod.cexplorer.io`.
