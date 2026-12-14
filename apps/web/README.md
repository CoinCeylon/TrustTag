# apps/web · TrustTag website

**Owner: P5 (generated mostly with AI).** Review buddy: P4. Code owner reviews: P5 + P4. P2 owns `src/components/proof-step.tsx`.

Every screen people see. Built with AI from the page specs below; P5 reviews and integrates. Talks only to the server API (`NEXT_PUBLIC_API_URL`) and, on the review page, to `@trusttag/midnight-client/browser`.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS · data fetching with `fetch` + types from `@trusttag/shared` · Playwright for end-to-end tests. Mobile-first: buyers and sellers use phones.

## Design rules (so every AI-generated page looks like one product)

- Colours (Ceylon teal palette; tokens `primary`, `primary-dark`, `primary-tint`, `accent`, `accent-dark`, `success`, `warning`, `surface`, `ink`, `card-border` in `src/app/globals.css`): primary `#0F5C5C`, primary-dark `#0B4545`, primary-tint `#E3EFEE`, accent `#E0A526`, accent-dark `#B8841A`, success `#2E7D32`, warning `#C2410C`, surface `#F6F8F7`, ink `#15201F`, card-border `#D9E6E4`.
- Font: Inter. Rounded corners `rounded-xl`. Cards with `shadow-sm`.
- Star rating: one shared `<Stars>` component. "Verified Purchase" tag: one shared `<VerifiedTag>` component.
- Every chain link uses `<ChainLink chainRef={…}>`: shows "Midnight proof" / "Cardano archive", hides itself if `explorerUrl` is null, shows "(demo)" if `mock` is true.
- Plain words on screen: say "verified on the blockchain", never "UTxO", "nullifier" or "commitment".
- English only for the hackathon; keep all text in `src/lib/strings.ts` so Sinhala/Tamil can be added later.

## Pages (specs for the AI)

| Route                       | Who                          | What it shows / does                                                                                                                                                                                                                                                                                                     | API used                                                           |
| --------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `/`                         | Everyone                     | Landing: problem, how it works in 3 steps, "Create your trust page" button                                                                                                                                                                                                                                               | —                                                                  |
| `/signup`                   | Seller                       | Name, slug (live check), phone → creates seller → redirects to dashboard                                                                                                                                                                                                                                                 | `POST /sellers`                                                    |
| `/dashboard/[slug]`         | Seller                       | Create order form; orders table (status badges); reviews with reply box; share panel (trust link, badge image, QR code, copy buttons for Facebook/Instagram/WhatsApp)                                                                                                                                                    | `POST /orders`, `GET /orders`, `GET /sellers/:slug/reviews`, reply |
| `/rider`                    | Courier rider                | List of parcels; "Mark delivered" button; shows the SMS that was sent                                                                                                                                                                                                                                                    | `GET /courier/parcels`, `POST /courier/deliveries`                 |
| `/dev/sms`                  | Demo only                    | Fake phone inbox showing mock SMS with tappable links                                                                                                                                                                                                                                                                    | `GET /dev/sms`                                                     |
| `/r/[slug]`                 | Buyer                        | Reads `#pass=` from the URL (opening the link sends it nowhere; it goes only into `submitReview`, which sends it once to `/midnight/submit-review` per Decision 004); stars + text; submit runs `submitReview` with `<ProofStep>` progress; then posts to `/reviews`; clear messages for `already_used` / `invalid_pass` | `submitReview`, `POST /reviews`                                    |
| `/s/[slug]`                 | Anyone                       | **Trust page:** name, big rating, verified deliveries, active since, fraud flags (if any), reviews list with `<VerifiedTag>` and chain links, seller replies                                                                                                                                                             | `GET /sellers/:slug/trust`, reviews                                |
| `/embed/[slug]`             | Seller's website (iframe)    | Compact widget: rating, counts, last 3 reviews, "Verify" links, "Powered by TrustTag"                                                                                                                                                                                                                                    | trust, reviews                                                     |
| `public/widget.js`          | Seller's website             | One-line script that inserts the `/embed/[slug]` iframe: `<script src=".../widget.js" data-seller="slug"></script>`                                                                                                                                                                                                      | —                                                                  |
| `/s/[slug]/opengraph-image` | WhatsApp / Facebook previews | **Link preview card** generated from live data: name, ★ rating, "N verified deliveries"                                                                                                                                                                                                                                  | trust                                                              |
| `/demo-shop`                | Demo only                    | Redirects to the demo shop, a separate site (`apps/demo-shop`, port 3001)                                                                                                                                                                                                                                                |
| `/demo-courier`             | Demo only                    | Redirects to the demo courier, a separate site (`apps/demo-courier`, port 3002)                                                                                                                                                                                                                                          |

## Folder layout

```
apps/web/
├── README.md
├── package.json                  # name @trusttag/web
├── src/
│   ├── app/                      # routes from the table above
│   ├── components/
│   │   ├── stars.tsx
│   │   ├── verified-tag.tsx
│   │   ├── chain-link.tsx
│   │   └── proof-step.tsx        # owned by P2
│   └── lib/
│       ├── api.ts                # typed fetch helpers, one per server route
│       └── strings.ts
├── public/widget.js
└── e2e/demo.spec.ts              # Playwright: DEMO_SCRIPT.md steps 1–9 on mocks
```

## Tasks (one AI session each, in order)

| #   | Phase | Task                                                                        | Done when                                                         |
| --- | ----- | --------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1   | 1     | App shell, design tokens, shared components, `lib/api.ts`                   | ✅ (#31)                                                          |
| 2   | 1     | `/signup` + `/dashboard/[slug]`                                             | ✅ (#32)                                                          |
| 3   | 1     | `/rider` + `/dev/sms`                                                       | ✅ Demo steps 1–2 on mocks (#34)                                  |
| 4   | 1     | `/r/[slug]` with mock `submitReview`                                        | ✅ Demo steps 4–5 on mocks (#34)                                  |
| 5   | 1     | `/s/[slug]` trust page                                                      | ✅ (#35)                                                          |
| 6   | 2     | Review page on real Midnight with P2's `<ProofStep>`                        | Sync 3 passes                                                     |
| 7   | 2     | Playwright demo test                                                        | Runs in CI on mocks                                               |
| 8   | 3     | `/embed`, `widget.js`, `/demo-shop`, Open Graph link preview, Cardano links | ✅ Demo step 9 (Cardano links dropped: no cardano-client in v1.1) |
| 9   | 4     | Landing page, phone polish                                                  |                                                                   |

## Widget and link preview

- A seller adds the widget to any website with one line (copied from their dashboard):
  `<script src="https://<web>/widget.js" data-seller="<slug>" async></script>`.
  `widget.js` puts `/embed/<slug>` in an iframe right after that line and sizes it to fit
  (the embed page posts its height with `postMessage`). `apps/demo-shop` shows it on a sample shop.
- `/s/<slug>/opengraph-image` is the WhatsApp / Facebook preview picture. Those apps fetch it
  from the internet, so it only shows when `WEB_BASE_URL` is a public address, not `localhost`.

## Rules

- Never read, log or send the `#pass` value anywhere except into `submitReview`.
- Never show buyer phone or address outside `/dashboard` and the masked rider view.
- Don't call midnight-client or cardano-client from server components; everything goes through the API, except `submitReview` in the browser.
