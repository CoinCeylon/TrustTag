# apps/server · TrustTag API

**Owner: P4 · Server and Integration Lead.** Review buddy: P3. Code owner reviews: P4 + P5.

The engine room: a REST API that stores orders and reviews, runs the mock courier and mock SMS, and **relays** events to Midnight and Cardano in the right order.

## Public interface

Every route, body and error is in `docs/INTERFACES.md` §6 and §7. Bodies are validated with zod schemas from `@trusttag/shared`. Do not add routes that aren't listed there.

## Stack

Express 4 · TypeScript · Prisma + SQLite (`DATABASE_URL=file:./dev.db`) · Vitest + Supertest · pino logger.

## Folder layout

```
apps/server/
├── README.md
├── package.json                # name @trusttag/server
├── prisma/schema.prisma        # Seller, Order, Delivery, Review (no secret column, ever)
├── src/
│   ├── index.ts                # start server on SERVER_PORT
│   ├── app.ts                  # express app, routes, error handler (for tests)
│   ├── env.ts                  # reads + validates env with zod
│   ├── logger.ts               # pino; redacts phone, address, secret
│   ├── chains.ts               # createMidnightClient + createCardanoClient, once
│   ├── routes/
│   │   ├── health.ts
│   │   ├── sellers.ts          # sellers, trust summary, reviews list, reply, badge.svg
│   │   ├── orders.ts
│   │   ├── courier.ts          # mock courier parcels + deliveries
│   │   ├── reviews.ts          # POST /reviews
│   │   ├── midnight.ts         # POST /midnight/submit-review (forwards to midnight-client)
│   │   └── dev-sms.ts          # GET /dev/sms (MOCK_SMS only)
│   ├── services/
│   │   ├── relay.ts            # the ordered steps of INTERFACES §6
│   │   ├── trust-summary.ts    # builds TrustSummary from DB + Midnight + Cardano
│   │   ├── fraud.ts            # REPEATED_ADDRESS, REPEATED_PHONE, BURST_OF_ORDERS
│   │   ├── sms.ts              # mock inbox (in memory)
│   │   └── badge-svg.ts
│   └── seed.ts                 # demo seller + a few orders
└── test/
    ├── routes.test.ts          # every route, on mocks
    └── relay.test.ts           # delivery → review → badge, on mocks
```

## Commands

```bash
pnpm --filter @trusttag/server dev        # http://localhost:4000/api
pnpm --filter @trusttag/server test
pnpm --filter @trusttag/server db:push    # prisma db push
pnpm --filter @trusttag/server seed       # demo data
pnpm --filter @trusttag/server demo:check # DEMO_SCRIPT steps 1-6 against a running server (PASS/FAIL per step)
pnpm --filter @trusttag/server typecheck  # src + test
```

**Configuration.** On start the server loads the repo-root `.env` (copy `.env.example`) and validates it in `src/env.ts`: `WEB_BASE_URL`, `SERVER_PORT`, `DATABASE_URL`, `USE_MOCK_MIDNIGHT`, `ENABLE_CARDANO` (must be `false` in v1.1) and `MOCK_SMS`. A bad value stops the server with a message naming the variable (never its value). Variables already set in the shell win over `.env`.

**Demo check (no website needed).** Start the server with `USE_MOCK_MIDNIGHT=true` and `MOCK_SMS=true`, then run `demo:check`. It creates a fresh seller (`demo-check-xxxxxx`) every run, so it can be repeated, and walks create seller → order → delivery → link from `/dev/sms` → submit-review (accepted) → `POST /reviews` → same pass again (`already_used`) → trust shows 1 review and 1 delivery. Options: `-- --api <url>` (default `NEXT_PUBLIC_API_URL`, else `http://localhost:4000/api`). It never prints the review pass secret. Against real Midnight each write takes about 25 s or more.

**Database.** `db:push` and `seed` also read the root `.env` (through `scripts/prisma.ts`). `DATABASE_URL=file:./dev.db` means `apps/server/prisma/dev.db`. First run: `db:push`, then `seed` (demo seller `nimmis-batiks` + 2 orders; safe to run twice). Tests use throwaway copies in the OS temp folder.

**Mock ledger after a restart.** In mock mode the Midnight ledger lives in memory and starts empty. At startup the server re-registers every seller in the database on it, so existing sellers can take new deliveries. Deliveries and reviews from before the restart are not restored: start the demo with a new order.

**Sign-up order.** `POST /sellers` calls Midnight `registerSeller` first and saves the seller only if that succeeds (120 s limit, else `503 CHAIN_UNAVAILABLE`; retrying is safe). In real mode that takes about 25 s.

**Show reviews in your own app.** The public read routes `GET /sellers/:slug`, `/sellers/:slug/trust`, `/sellers/:slug/reviews` and `/sellers/:slug/badge.svg` allow every origin (CORS `*`), so a seller's own website or app can load its reviews straight from the browser. They return only public data. Every other route (orders, replies, courier, proof route) stays limited to `WEB_BASE_URL`.

```js
const res = await fetch("https://<trusttag>/api/sellers/nimmis-batiks/reviews");
const { items } = await res.json(); // each item has rating, text, createdAt and its Midnight link
```

There are two other ways to show reviews without writing any code. The website widget is one line: `<script src="https://<trusttag-web>/widget.js" data-seller="nimmis-batiks" async></script>`. The badge is an image: `<img src="https://<trusttag>/api/sellers/nimmis-batiks/badge.svg">`.

**Webhooks: orders and deliveries arrive by themselves (v1.2).** A shop's system and a courier's system can push events instead of anyone typing in the dashboard or the rider page. Both are safe to retry: a repeat never makes a second order, commitment or SMS.

```sh
# The shop: a new order (201 created; 200 + the same order if sent again)
curl -X POST http://localhost:4000/api/integrations/orders -H "content-type: application/json" \
  -d '{"sellerSlug":"nimmis-batiks","externalOrderId":"SHOP-1001","item":"Batik saree","priceLkr":6500,"buyerPhone":"0771234567","deliveryAddress":"12 Temple Road, Kandy"}'

# The courier: delivered (same relay as /courier/deliveries; a repeat gives 200 with sms: null)
curl -X POST http://localhost:4000/api/integrations/delivery-events -H "content-type: application/json" \
  -d '{"sellerSlug":"nimmis-batiks","externalOrderId":"SHOP-1001","courierId":"mock-courier-1"}'
```

The order is matched by seller + the shop's own order number (`externalOrderId`). `deliveredAt` (ISO) is optional. There's no auth, like `POST /orders` (hackathon simplification). Production would add a per-seller signing key.

**Pitch simulator.** `pnpm --filter @trusttag/server webhook:demo -- --seller <slug>` plays the shop (the order appears on the dashboard), waits for Enter, then plays the courier (Midnight commitment + demo SMS). Add `--yes` to skip the pause and `--api <url>` for another server. It never prints the review pass secret: tap the link in `/dev/sms`.

**Two-seller demo setup.** `pnpm --filter @trusttag/server demo:setup` creates the two demo sellers if they're missing: Amaya's Cakes (`amayas-cakes`, a manual WhatsApp/Facebook seller) and Nimmi's Batiks (`nimmis-batiks`, connected through `apps/demo-shop` on port 3001 and `apps/demo-courier` on port 3002). It's safe to re-run, and it takes about 30 s per new seller on real Midnight. The website's `/demo` page is the presenter guide for both.

## Important behaviour

- **The review pass secret never touches the database or the logger.** It lives in memory in `relay.ts` only until the SMS is sent, and in the mock SMS inbox (memory) when `MOCK_SMS=true`. If `addCommitment` fails or times out, the secret is kept in memory for that one order with the seller's delivery count from before the call: on the rider's retry, a higher count means the commitment landed, so the delivery finishes with the same secret instead of counting twice (PR #28 review, point 2).
- **`POST /midnight/submit-review`** holds the secret in its body (Decision 004, option C). The body is validated, passed to `submitReviewServerSide` once, and never stored or logged.
- **`POST /reviews`** waits up to 30 s for the indexer to show a fresh review in real mode (mock: immediately). Orders are never set to `reviewed`: the server can't know which order a review came from, by design (privacy rule 3).
- **Seller replies:** one per review, set atomically; a second reply is `409 REVIEW_ALREADY_EXISTS`. There is no edit or delete route.
- **Fraud flags (simple rules):** same delivery address on 3+ orders for one seller → `REPEATED_ADDRESS`; same buyer phone on 3+ orders → `REPEATED_PHONE`; 10+ orders in one hour → `BURST_OF_ORDERS`. Compare normalised values; store only hashed copies for this.
- **Chain calls can be slow** (Midnight proofs, Cardano confirmation). Use a 120-second timeout, return `CHAIN_UNAVAILABLE` (503) on failure, and never leave an order half-updated: update the DB only after the chain step it depends on succeeds.
- **Trust numbers:** `reviewCount` and `ratingAverage` come from Midnight (`getSellerState`); `verifiedDeliveryCount` from Midnight's `deliveryCount`. Cardano data adds `badge` and archive links.

## Tasks (one AI session each, in order)

| #   | Phase | Task                                                                                                                            | Done when                            |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | 0     | **Scaffold the whole repo** from all READMEs: workspace, tsconfig, lint, empty packages with correct names/exports, CI workflow | Everyone runs `pnpm dev`             |
| 2   | 1     | `env.ts`, `logger.ts` (with redaction), `app.ts`, `/health`                                                                     |                                      |
| 3   | 1     | Prisma schema + sellers + orders routes, with tests                                                                             |                                      |
| 4   | 1     | Courier routes + relay (delivery part) + mock SMS + `/dev/sms`                                                                  | Demo steps 1–2 work on mocks ✅ (P5) |
| 5   | 1     | `/midnight/submit-review` + `POST /reviews` + reviews list + reply                                                              | Demo steps 4–5 work on mocks ✅ (P5) |
| 6   | 1     | Trust summary + badge SVG + seed data                                                                                           | Sync 2 passes ✅ (P5)                |
| 7   | 2     | Switch to real Midnight; timeouts; error handling                                                                               | Sync 3 passes                        |
| 8   | 3     | Switch to real Cardano; fraud flags                                                                                             | Sync 4 passes                        |
| 9   | 4     | Run the demo after each merge; fix integration bugs; prepare demo `.env`                                                        |                                      |
