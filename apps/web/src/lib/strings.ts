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
  signup: {
    title: "Create your trust page",
    lead: "One link for all your pages. Only buyers who really received a parcel can review you.",
    name: "Shop name",
    namePlaceholder: "Nimmi's Batiks",
    slug: "Your TrustTag link",
    slugHint: "Lowercase letters, numbers and hyphens.",
    slugChecking: "Checking…",
    slugFree: "This link is free.",
    slugTaken: "This link is already taken.",
    slugInvalid: "Use 3–40 lowercase letters, numbers or hyphens.",
    phone: "Your phone number",
    phoneHint: "Only TrustTag sees this. It is never shown on your trust page.",
    submit: "Create my trust page",
    submitting:
      "Setting up your page on the blockchain… this can take up to 30 seconds.",
  },
  dashboard: {
    title: "Seller dashboard",
    notFound:
      "No seller with this link. Check the address or create a trust page.",
    viewTrustPage: "View my trust page",
    share: {
      title: "Share your trust page",
      lead: "Post this link on Facebook, Instagram and WhatsApp, or show the QR code at your stall.",
      whatsapp: "Share on WhatsApp",
      facebook: "Share on Facebook",
      shareText: (name: string, url: string) =>
        `See verified reviews from real buyers of ${name}: ${url}`,
      qrAlt: "QR code for your trust page",
      badgeAlt: "Your TrustTag badge",
      badgeHint: "Your live badge image. Add it to posts and your website.",
      widget: "Website widget",
      widgetHint:
        "Paste this into your shop website to show your rating and latest reviews.",
    },
    newOrder: {
      title: "New order",
      lead: "Add the order before handing the parcel to the courier. The buyer will get a review link once it is delivered.",
      item: "Item",
      itemPlaceholder: "Batik saree",
      price: "Price (LKR)",
      buyerPhone: "Buyer's phone",
      buyerPhonePlaceholder: "07X XXX XXXX",
      address: "Delivery address",
      addressPlaceholder: "No. 12, Galle Road, Colombo 03",
      submit: "Add order",
      added: "Order added. Hand the parcel to the courier.",
      privacy:
        "The buyer's phone and address are only shown to you and the courier.",
    },
    orders: {
      title: "Orders",
      empty: "No orders yet.",
      item: "Item",
      buyer: "Buyer",
      status: "Status",
      date: "Date",
      statuses: {
        created: "Waiting for delivery",
        delivered: "Delivered",
        reviewed: "Reviewed",
      },
    },
    reviews: {
      title: "Reviews",
      empty:
        "No reviews yet. They appear here after buyers review a delivered order.",
      rule: "Reviews can't be edited or deleted, not by you and not by us. You can post one public reply to each review.",
      replyLabel: "Your public reply",
      replyPlaceholder: "Thank you for your order!",
      replySubmit: "Post reply",
      yourReply: "Your reply",
    },
  },
} as const;
