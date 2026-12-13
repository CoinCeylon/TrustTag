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
    nav: {
      home: "Home",
      rider: "Rider app",
      sms: "Demo SMS",
    },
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
    titlePrefix: "Reviews your buyers can ",
    titleAccent: "actually trust",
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
    viewTrustPage: "View trust page",
    newOrderButton: "New order",
    closeOrderForm: "Hide form",
    howItWorksToggle: "How it works",
    networkLive: "Live on Midnight",
    networkDemo: "Demo mode (practice chain)",
    fraudFlagsTitle: "Account alerts",
    guide: {
      title: "How TrustTag works for your shop",
      dismiss: "Got it",
      steps: [
        {
          title: "Add an order",
          body: "Enter the item and buyer. Their details stay private.",
        },
        {
          title: "Courier delivers",
          body: "The buyer gets a one-time review link by SMS.",
        },
        {
          title: "Get a verified review",
          body: "Real, anonymous, and permanent. You can reply once.",
        },
      ],
      demoHint: "Testing the demo? Mark waiting parcels delivered in the",
      demoRiderLink: "Rider app",
      demoSmsJoin: "then open the review link in the",
      demoSmsLink: "Demo SMS inbox",
    },
    kpis: {
      rating: "Average rating",
      noRating: "No ratings yet",
      deliveries: "Verified deliveries",
      deliveriesHint: "Recorded on-chain",
      awaitingReview: "Awaiting review",
      awaitingReviewHint: "Delivered, not yet reviewed",
      needsReply: "Needs reply",
      needsReplyHint: "Unreplied verified reviews",
    },
    tabs: {
      orders: "Orders",
      reviews: "Reviews",
      share: "Share & embed",
    },
    share: {
      title: "Share your trust page",
      lead: "Post this link on Facebook, Instagram and WhatsApp, or show the QR code at your stall.",
      whatsapp: "Share on WhatsApp",
      facebook: "Share on Facebook",
      shareText: (name: string, url: string) =>
        `See verified reviews from real buyers of ${name}: ${url}`,
      qrTitle: "Storefront QR code",
      qrHint: "Print this for parcel slips or your market stall.",
      qrDownload: "Download QR",
      qrAlt: "QR code for your trust page",
      badgeTitle: "Live trust badge",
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
      submitting: "Adding order…",
      added: "Order added. Hand the parcel to the courier.",
      privacy:
        "The buyer's phone and address are only shown to you and the courier.",
    },
    orders: {
      title: "Orders",
      empty: "No orders yet. Add your first order above to get started.",
      emptyFiltered: "No orders match this filter.",
      searchPlaceholder: "Search item, phone or address…",
      privacyNote:
        "For buyer privacy, reviews are never linked back to a specific order.",
      filters: {
        all: "All",
        created: "Waiting",
        delivered: "Delivered",
        reviewed: "Reviewed",
      },
      pipeline: {
        created: "Logged",
        delivered: "Delivered",
        reviewed: "Reviewed",
      },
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
      emptyFiltered: "No reviews match this filter.",
      filters: {
        all: "All",
        unreplied: "Needs reply",
        replied: "Replied",
      },
      rule: "Reviews can't be edited or deleted, not by you and not by us. You can post one public reply to each review.",
      writeReply: "Write reply",
      cancelReply: "Cancel",
      replyLabel: "Your public reply",
      replyPlaceholder: "Thank you for your order!",
      replySubmit: "Post reply",
      replySubmitting: "Posting…",
      yourReply: "Your reply",
    },
  },
  rider: {
    title: "Rider app",
    courier: (name: string) => `${name} · deliveries`,
    lead: "Parcels waiting for delivery. Tap Mark delivered once the buyer has the parcel.",
    empty: "No parcels waiting. New orders appear here automatically.",
    to: "Deliver to",
    phone: "Buyer",
    seller: "From",
    markDelivered: "Mark delivered",
    delivering: "Recording the delivery on the blockchain…",
    delivered: "Delivered",
    smsSent: (to: string) => `Review link sent by SMS to ${to}.`,
    smsOff: "Delivered. (SMS sending is switched off on this server.)",
    recentTitle: "Just delivered",
  },
  sms: {
    title: "Demo phone",
    lead: "Pretend buyer phone for the demo. Real buyers get these as normal SMS messages.",
    empty: "No messages yet. Mark a parcel as delivered in the rider app.",
    from: "TrustTag",
    to: "To",
    open: "Open review link",
    off: "The demo SMS inbox is switched off on this server (MOCK_SMS=false).",
  },
  review: {
    title: "Review your order",
    heading: (seller: string) => `How was your order from ${seller}?`,
    lead: "Your parcel was delivered by a TrustTag partner courier, so your review will show as a Verified Purchase.",
    privacy:
      "Your name, phone number and address are never shown. The blockchain proves you really bought, without saying who you are.",
    rules:
      "One review per delivery. Nobody can edit or delete it, not the seller and not TrustTag.",
    ratingLabel: "Your rating",
    textLabel: "Your review",
    textPlaceholder:
      "What did you buy? Did it arrive on time and as described?",
    charsLeft: (n: number) => `${n} characters left`,
    submit: "Post my review",
    pickRating: "Tap the stars to rate.",
    badLink:
      "This review link is incomplete. Open the full link from your SMS again.",
    sellerMissing: "We couldn't find this shop.",
    saving: "Saving your review…",
    saveFailed:
      "Your review is recorded on the blockchain, but we couldn't save its text yet.",
    saveRetry: "Try saving again",
    doneTitle: "Thank you! Your review is live.",
    doneBody:
      "It now appears on the seller's trust page as a Verified Purchase.",
    seeTrustPage: "See it on the trust page",
  },
  trust: {
    verifiedBy: "Verified by TrustTag",
    reviews: (n: number) => `${n} ${n === 1 ? "review" : "reviews"}`,
    deliveries: (n: number) =>
      `${n} verified ${n === 1 ? "delivery" : "deliveries"}`,
    activeSince: (month: string) => `On TrustTag since ${month}`,
    newSeller: "No reviews yet",
    demoData:
      "Demo data: this server runs on a practice copy of the blockchain.",
    flagsTitle: "Things to know",
    howTitle: "Why you can trust these reviews",
    how: [
      {
        icon: "check",
        label: "Real buyers only",
        body: "One review per delivered parcel.",
      },
      {
        icon: "anonymous",
        label: "Anonymous",
        body: "No names, numbers or addresses.",
      },
      {
        icon: "lock",
        label: "Permanent",
        body: "Nobody can edit or delete reviews.",
      },
    ],
    reviewsTitle: "Reviews",
    noReviews:
      "No reviews yet. Reviews appear here after buyers receive their parcels.",
    sellerReply: (name: string) => `Reply from ${name}`,
    more: "Show more reviews",
    notFoundTitle: "Trust page not found",
    metaTitle: (name: string) => `${name}: verified reviews`,
    metaDescription: (name: string, rating: string, deliveries: number) =>
      `${name} on TrustTag: ${rating} · ${deliveries} verified deliveries. Reviews only from buyers whose parcel really arrived.`,
    ogFooter: "Reviews only from buyers whose parcel really arrived",
  },
  embed: {
    title: (name: string) => `${name} · TrustTag widget`,
    latest: "Latest reviews",
    seeAll: "See all reviews and check them yourself →",
    poweredBy: "Powered by TrustTag",
    notFound: "This TrustTag widget points to a seller that doesn't exist.",
    unavailable: "TrustTag reviews can't load right now.",
  },
} as const;
