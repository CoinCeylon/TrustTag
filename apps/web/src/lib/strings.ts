/**
 * Every piece of on-screen text, in plain words (apps/web/README.md → Design rules).
 * Kept in one place so Sinhala and Tamil can be added later.
 */
export const STRINGS = {
  app: {
    name: "TrustTag",
    tagline:
      "Verified, anonymous reviews for sellers on Facebook, Instagram and WhatsApp. The courier is the witness; the blockchain keeps the record.",
    headerNote: "Verified reviews",
    footer: "TrustTag · UniHack 2026 · test networks only, no real money",
  },
  common: {
    loading: "Loading…",
    retry: "Try again",
    copy: "Copy",
    copied: "Copied",
    lkr: (amount: number) => `LKR ${amount.toLocaleString("en-LK")}`,
    noReviewsYet: "No reviews yet",
    demo: "(demo)",
  },
  chain: {
    midnight: "Midnight proof",
    cardano: "Cardano archive",
    tx: "tx",
  },
  verifiedTag: "Verified Purchase",
  errors: {
    serverDown:
      "We can't reach the TrustTag server right now. Check your connection and try again.",
    notAvailable: "This isn't available right now.",
    unexpected: "Something went wrong. Please try again.",
    badResponse:
      "The server sent something we didn't expect. Please tell the TrustTag team.",
  },
  landing: {
    title: "Reviews your buyers can actually trust",
    lead: "Screenshot reviews are easy to fake, so buyers insist on cash on delivery. TrustTag gives sellers one link with reviews that only real buyers can leave, that nobody can delete, and that anyone can check.",
    stepsTitle: "How it works",
    steps: [
      {
        title: "Ship with a partner courier",
        body: "When the rider confirms delivery, the buyer gets an SMS with a private, one-time review link.",
      },
      {
        title: "The buyer leaves one review",
        body: "No app, no sign-up. The blockchain proves they really bought, without revealing who they are.",
      },
      {
        title: "Share your trust page",
        body: "Post one link on Facebook, Instagram and WhatsApp. Nobody can edit or delete a review, not even us.",
      },
    ],
    cta: "Create your trust page",
    demoTitle: "Demo",
    demoLinks: {
      trustPage: "Trust page of the demo seller",
      dashboard: "Seller dashboard",
      rider: "Rider app (courier)",
      sms: "Demo phone inbox (SMS)",
      shop: "Sample shop with the widget",
    },
  },
} as const;
