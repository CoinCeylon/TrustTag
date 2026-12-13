# TrustTag interfaces (the contract between all parts)

**Owner: P5.** Version: **v1.2** (v1 frozen at Sync 1; v1.1 and v1.2 changes are listed in §11). Changes only through the process in `TEAM_WORKFLOW.md` § Interface changes.

Everything one person calls from another person's part is defined here. If it isn't here, it doesn't exist yet: ask, don't invent.

The TypeScript versions of §2, §3, §6 and §9 live in `packages/shared/src`. **This file and that code must always match.** If they differ, raise it immediately.

---

## 1. Names, IDs and units

| Thing              | Format                                                         | Example                    | Created by                                        |
| ------------------ | -------------------------------------------------------------- | -------------------------- | ------------------------------------------------- |
| `sellerSlug`       | lowercase letters, digits, hyphens; 3–40 chars; unique         | `nimmis-batiks`            | Seller, at sign-up                                |
| `sellerId`         | UUID v4 (database ID)                                          | `3f2a…`                    | Server (P4)                                       |
| `sellerKey`        | `Hex32` = `sha256(sellerSlug)`; the seller's ID on both chains | `9c1d…` (64 hex chars)     | `sellerKeyFromSlug()` in shared                   |
| `orderId`          | UUID v4                                                        |                            | Server (P4)                                       |
| `orderHash`        | `Hex32` = `sha256(orderId + "                                  | " + sellerSlug)`           |                                                   | `hashOrder()` in shared |
| `reviewPassSecret` | `Hex32`, 32 random bytes                                       |                            | `newReviewPassSecret()` in shared                 |
| `commitment`       | `Hex32`, Midnight hash of (secret, sellerKey)                  |                            | `computeCommitment()` in midnight-client **only** |
| `nullifier`        | `Hex32`, Midnight hash of secret                               |                            | `computeNullifier()` in midnight-client **only**  |
| `reviewHash`       | `Hex32` = `sha256(sellerSlug + "                               | " + rating + "             | " + text.trim())`                                 |                         | `hashReview()` in shared |
| `courierId`        | short string from `COURIERS` constant                          | `mock-courier-1`           | shared constants                                  |
| `Hex32`            | exactly 64 lowercase hex characters, no `0x`                   |                            |                                                   |
| Money              | integer LKR                                                    | `2500`                     |                                                   |
| Rating             | integer 1–5                                                    | `5`                        |                                                   |
| Rating on chain    | `ratingX100` integer (4.67 → 467)                              |                            |                                                   |
| Dates              | ISO 8601 UTC string                                            | `2026-12-12T08:30:00.000Z` |                                                   |

Rule: **nobody computes a hash or ID with their own code.** Always call the named helper.

---

## 2. Shared data types

Defined as zod schemas in `packages/shared/src/schemas.ts`; TypeScript types are inferred from them.

```ts
type ChainName = "midnight" | "cardano";

interface ChainRef {
  // a pointer to a transaction on a chain
  chain: ChainName;
  txId: string;
  explorerUrl: string | null; // null if the chain has no public explorer link
  mock: boolean; // true when produced by a mock client
}

interface Seller {
  // public view
  id: string;
  slug: string;
  name: string;
  createdAt: string;
  sellerKey: Hex32;
  midnightRegistered: boolean;
}

type OrderStatus = "created" | "delivered" | "reviewed";

interface Order {
  // seller dashboard view (contains private buyer data)
  id: string;
  sellerSlug: string;
  item: string;
  priceLkr: number;
  buyerPhone: string; // only returned to the seller's dashboard routes
  deliveryAddress: string; // only returned to the seller's dashboard routes
  status: OrderStatus;
  createdAt: string;
  delivery: DeliveryRecord | null;
}

interface DeliveryRecord {
  orderHash: Hex32;
  courierId: string;
  deliveredAt: string;
  midnight: ChainRef | null; // commitment added
  cardano: ChainRef | null; // delivery receipt (null if Cardano disabled; always null in v1.1, see §5)
}

interface Review {
  // public view; never contains buyer data
  id: string;
  sellerSlug: string;
  rating: number; // 1-5
  text: string; // 1-1000 chars
  reviewHash: Hex32;
  nullifier: Hex32; // v1.1: the review's one-time stamp; already public on Midnight
  createdAt: string;
  verifiedPurchase: true;
  midnight: ChainRef; // the accepted review proof
  cardano: ChainRef | null; // permanent archive copy (always null in v1.1, see §5)
  sellerReply: string | null;
}

interface FraudFlag {
  code: "REPEATED_ADDRESS" | "REPEATED_PHONE" | "BURST_OF_ORDERS";
  message: string; // plain English, shown on the trust page
  count: number;
}

interface TrustSummary {
  // what the trust page, badge, widget and link preview show
  sellerSlug: string;
  sellerName: string;
  ratingAverage: number | null; // 1 decimal, null if no reviews
  reviewCount: number;
  verifiedDeliveryCount: number;
  activeSince: string;
  flags: FraudFlag[];
  badge: { assetId: string; explorerUrl: string | null } | null; // always null in v1.1, see §5
  sources: {
    midnight: "live" | "mock";
    cardano: "live" | "mock" | "disabled";
  };
}

interface MockSms {
  // only exists when MOCK_SMS=true
  id: string;
  toMasked: string; // "07X XXX 4567"
  body: string;
  link: string; // the review link, includes the secret in the # fragment
  sentAt: string;
}
```

---

## 3. Helpers in `@trusttag/shared` (P5)

```ts
newReviewPassSecret(): Hex32                       // 32 random bytes, works in Node and browser
sellerKeyFromSlug(slug: string): Hex32             // sha256(slug)
hashOrder(orderId: string, sellerSlug: string): Hex32
hashReview(input: { sellerSlug: string; rating: number; text: string }): Hex32
buildReviewLink(webBaseUrl: string, sellerSlug: string, secret: Hex32): string
parseReviewLink(url: string): { sellerSlug: string; secret: Hex32 } | null
toRatingX100(average: number): number
isHex32(value: string): boolean
class TrustTagError extends Error { code: ErrorCode; httpStatus: number }
```

**Test vectors** (pinned in `packages/shared/test/shared.test.ts`; any other implementation must produce the same):

| Call                                                                            | Result                                                             |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `sellerKeyFromSlug("nimmis-batiks")`                                            | `59e97f7822c2311192603d56cd45a2a3b2e92128350906fdc1923a49b8a27e60` |
| `hashOrder("00000000-0000-4000-8000-000000000001", "nimmis-batiks")`            | `e77bd21f2bafe909c2ea6face6f47efe66a4ebb55e2dcecb0cba45b3dfd3449b` |
| `hashReview({ sellerSlug: "nimmis-batiks", rating: 5, text: "Lovely saree!" })` | `503d593fbb07e6fb648e750cbce8a95dd7a4eb8194ad1f85da3ae39a5dd8355d` |

**Review link format:** `{WEB_BASE_URL}/r/{sellerSlug}#pass={secret}`

The secret sits after `#`, so opening the link doesn't send it to any server. When the buyer submits, the review page sends it to `POST /midnight/submit-review` (Decision 004, option C), which uses it once to make the proof and never stores or logs it.

---

## 4. `@trusttag/midnight-client` (P2)

Two entry points. Both have a real and a mock implementation with identical behaviour, chosen by `USE_MOCK_MIDNIGHT`.

### 4a. Server side: `@trusttag/midnight-client` (used by P4)

```ts
createMidnightClient(env: NodeJS.ProcessEnv): MidnightClient

interface MidnightClient {
  mode: 'real' | 'mock';

  /** Operator-only. Registers a seller in the VerifiedBuyers contract. Idempotent. */
  registerSeller(sellerKey: Hex32): Promise<ChainRef>;

  /** Operator-only. Adds a delivery commitment for a seller. Increments their delivery count. */
  addCommitment(sellerKey: Hex32, commitment: Hex32): Promise<ChainRef>;

  /** Pure. Same hash as the Compact contract. The ONLY way to make a commitment. */
  computeCommitment(secret: Hex32, sellerKey: Hex32): Hex32;

  /** Pure. Same hash as the Compact contract. */
  computeNullifier(secret: Hex32): Hex32;

  /** Reads the seller's public state from the Midnight ledger (via the indexer). */
  getSellerState(sellerKey: Hex32): Promise<MidnightSellerState>;

  /** True if the ledger shows this nullifier used for this seller with this reviewHash. */
  isReviewRecorded(sellerKey: Hex32, nullifier: Hex32, reviewHash: Hex32): Promise<boolean>;

  /**
   * Server-side review submission. Used ONLY by the route POST /api/midnight/submit-review:
   * always in mock mode (so browser and server share one mock ledger), and in real mode
   * only if Decision 004 chose option C. Must not store or log the secret.
   */
  submitReviewServerSide(input: {
    sellerKey: Hex32; secret: Hex32; rating: number; reviewHash: Hex32;
  }): Promise<SubmitReviewResult>;
}

interface MidnightSellerState {
  registered: boolean;
  deliveryCount: number;
  reviewCount: number;
  ratingSum: number;
}
```

**Read-only reader (v1.1).** Needs no secret and no wallet. `MidnightClient` has these same three reads plus `mode` and `contractAddress`, so a client can be used wherever a reader is expected.

```ts
createMidnightReader(env: NodeJS.ProcessEnv): MidnightReader
// real: reads the public Midnight indexer; mock: reads GET /api/dev/midnight-ledger (§6)

interface MidnightReader {
  mode: 'real' | 'mock';
  contractAddress: string;
  getSellerState(sellerKey: Hex32): Promise<MidnightSellerState>;
  /** Review records in ledger order, starting at fromIndex (default 0). */
  listReviews(fromIndex?: number): Promise<MidnightReviewRecord[]>;
  isReviewRecorded(sellerKey: Hex32, nullifier: Hex32, reviewHash: Hex32): Promise<boolean>;
}

interface MidnightReviewRecord {     // zod schema in shared
  index: number;                     // position in the ledger, from 0
  sellerKey: Hex32;
  nullifier: Hex32;
  reviewHash: Hex32;
  rating: number;                    // 1-5
}
```

### 4b. Browser side: `@trusttag/midnight-client/browser` (used by P5's review page)

```ts
/** Proves "I hold a valid review pass for this seller" and records the review on Midnight. */
submitReview(input: {
  sellerKey: Hex32;
  secret: Hex32;
  rating: number;
  reviewHash: Hex32;
}): Promise<SubmitReviewResult>

type SubmitReviewResult =
  | { status: 'accepted'; nullifier: Hex32; midnight: ChainRef }
  | { status: 'already_used' }      // nullifier already on the ledger
  | { status: 'invalid_pass' }      // commitment not found for this seller
  | { status: 'error'; message: string };

/** Optional progress callback for the UI: 'proving' takes the longest. */
type SubmitStage = 'preparing' | 'proving' | 'submitting' | 'confirming';
submitReview(input, onStage?: (stage: SubmitStage) => void)
```

### 4c. Browser reads: `@trusttag/midnight-client/browser` (v1.1)

Read Midnight straight from the visitor's browser, so the trust page's "Verify independently" panel (P3's `<VerifyPanel>`) doesn't have to trust TrustTag's server.

```ts
/** The seller's public counters. */
readSellerState(sellerKey: Hex32): Promise<MidnightSellerState>
/** This seller's review records, in ledger order. */
readReviews(sellerKey: Hex32): Promise<MidnightReviewRecord[]>
/** Counters plus review hashes in one read. This is what <VerifyPanel readSellerOnChain={…}> takes. */
readSellerOnChain(sellerKey: Hex32): Promise<OnChainSellerVerificationData>

interface OnChainSellerVerificationData {   // zod schema in shared
  state: MidnightSellerState;
  reviewHashes?: Hex32[];      // reviewHashes recorded for this seller, if the reader can list them
  blockHeight?: number;
  network?: string;            // e.g. 'preview'
  contractAddress?: string;
}
```

- **Mock mode:** all three read `GET /api/dev/midnight-ledger` (§6), the server's shared mock ledger.
- **Real mode:** they read the public Midnight indexer (`NEXT_PUBLIC_MIDNIGHT_INDEXER_URL`) for `NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS`.

**Proof step component (v1.1).** P2 owns `apps/web/src/components/proof-step.tsx`. The review page renders it as:

```tsx
<ProofStep stage={stage} result={result} />
// stage: SubmitStage | null (null before the buyer presses submit)
// result?: SubmitReviewResult | null (submitReview's answer once it arrives)
```

How the proof is produced and who pays the fee is P2's decision (Phase 0 spike, recorded in `docs/DECISIONS.md`). The web page only ever calls `submitReview`; what happens inside is P2's business.

- **Mock mode:** browser `submitReview` calls `POST /api/midnight/submit-review`, which calls the server mock's `submitReviewServerSide`. One shared mock ledger.
- **Real mode, option A:** browser proves via `NEXT_PUBLIC_PROOF_SERVER_URL`; no server route involved.
- **Real mode, option C:** same as mock mode, but with the real client.

---

## 5. `@trusttag/cardano-client` (P3)

> **Status in v1.1: not built for the demo.** Cardano's role is now the optional, read-only anchor in §12 (`apps/anchor`). The server runs with `ENABLE_CARDANO=false`, so every `cardano` field is `null`, `TrustSummary.badge` is `null` and `sources.cardano` is `'disabled'`. Clients must handle these as null. The interface below stays so the switch can be turned on later without any type changes.

Server side only. Real, mock or disabled, chosen by `USE_MOCK_CARDANO` and `ENABLE_CARDANO`. In **disabled** mode every write returns `null` and reads return empty results, so the server never needs `if` checks.

```ts
createCardanoClient(env: NodeJS.ProcessEnv): CardanoClient

interface CardanoClient {
  mode: 'real' | 'mock' | 'disabled';

  /** Writes a courier-signed delivery receipt (transaction metadata, label 7373). */
  recordDelivery(input: {
    sellerKey: Hex32; orderHash: Hex32; courierId: string; deliveredAt: string;
  }): Promise<ChainRef | null>;

  /** Locks a permanent copy of a review at the review_vault script (can never be spent). */
  archiveReview(input: {
    sellerKey: Hex32; reviewHash: Hex32; rating: number; midnightTxId: string; createdAt: string;
  }): Promise<ChainRef | null>;

  /** Mints the seller's badge the first time, updates its datum afterwards. */
  upsertBadge(input: {
    sellerKey: Hex32; sellerSlug: string; ratingX100: number; reviewCount: number; deliveryCount: number;
  }): Promise<{ ref: ChainRef; assetId: string } | null>;

  /** Reads everything TrustTag has written on Cardano for this seller. */
  getSellerOnChain(sellerKey: Hex32): Promise<{
    deliveries: { orderHash: Hex32; courierId: string; deliveredAt: string; ref: ChainRef }[];
    reviews: { reviewHash: Hex32; rating: number; midnightTxId: string; ref: ChainRef }[];
    badge: { assetId: string; ratingX100: number; reviewCount: number; deliveryCount: number } | null;
  }>;

  /** https://preprod.cexplorer.io/tx/<txId> */
  explorerTxUrl(txId: string): string;
}
```

---

## 6. Server HTTP API (P4) — base URL `{NEXT_PUBLIC_API_URL}` = `http://localhost:4000/api`

All bodies are JSON. Request and response bodies are validated with the zod schemas in `@trusttag/shared` (`schemas.ts`, names in brackets).

| Method | Path                                      | Body → Response                                                                                                                                                                                                                  | Used by                                                       |
| ------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| GET    | `/health`                                 | → `{ ok, midnight: mode, cardano: mode }`                                                                                                                                                                                        | everyone                                                      |
| POST   | `/sellers`                                | `CreateSellerInput {name, slug, phone}` → `Seller` (201). Also calls `registerSeller`                                                                                                                                            | web: sign-up                                                  |
| GET    | `/sellers/:slug`                          | → `Seller`                                                                                                                                                                                                                       | web                                                           |
| GET    | `/sellers/:slug/trust`                    | → `TrustSummary`                                                                                                                                                                                                                 | web: trust page, widget, link preview                         |
| GET    | `/sellers/:slug/reviews?limit=20&cursor=` | → `{ items: Review[], nextCursor: string \| null }`                                                                                                                                                                              | web                                                           |
| POST   | `/sellers/:slug/reviews/:reviewId/reply`  | `{ text }` → `Review`                                                                                                                                                                                                            | web: dashboard                                                |
| GET    | `/sellers/:slug/badge.svg`                | → SVG image (rating, verified deliveries)                                                                                                                                                                                        | social posts, widget                                          |
| POST   | `/orders`                                 | `CreateOrderInput {sellerSlug, item, priceLkr, buyerPhone, deliveryAddress}` → `Order` (201)                                                                                                                                     | web: dashboard                                                |
| GET    | `/orders?sellerSlug=`                     | → `Order[]` (newest first)                                                                                                                                                                                                       | web: dashboard                                                |
| GET    | `/courier/parcels`                        | → `Order[]` with status `created` (address shown, phone masked)                                                                                                                                                                  | web: rider page                                               |
| POST   | `/courier/deliveries`                     | `ConfirmDeliveryInput {orderId, courierId}` → `{ order: Order, sms: MockSms \| null }`                                                                                                                                           | web: rider page                                               |
| POST   | `/reviews`                                | `CreateReviewInput {sellerSlug, rating, text, nullifier, midnightTxId}` → `Review` (201)                                                                                                                                         | web: review page                                              |
| GET    | `/dev/sms`                                | → `MockSms[]` (only when `MOCK_SMS=true`, else 404)                                                                                                                                                                              | web: demo SMS inbox                                           |
| POST   | `/midnight/submit-review`                 | `ServerSubmitReviewInput {sellerKey, secret, rating, reviewHash}` → `SubmitReviewResult`. Calls `midnight.submitReviewServerSide`. Never stores or logs the body                                                                 | midnight-client/browser only (see §4b)                        |
| GET    | `/dev/midnight-ledger`                    | → `MidnightLedgerSnapshot { reviews: MidnightReviewRecord[], sellers: { sellerKey, state: MidnightSellerState }[] }`: the whole **mock** Midnight ledger. Only when `USE_MOCK_MIDNIGHT=true`, else 404 (like `/dev/sms`). _v1.1_ | midnight-client mock reader and browser reads only (§4a, §4c) |
| POST   | `/integrations/orders`                    | `OrderEvent {sellerSlug, item, priceLkr, buyerPhone, deliveryAddress, externalOrderId}` → `Order`: 201 when created, 200 with the same order when the same `externalOrderId` comes again. _v1.2_ | shops' systems (webhook) |
| POST   | `/integrations/delivery-events`           | `DeliveryEvent {sellerSlug, externalOrderId, courierId, deliveredAt?}` → `{ order: Order, sms: MockSms \| null }`. Same steps as `/courier/deliveries`; an already-delivered order gives 200 with `sms: null` and nothing new. _v1.2_ | couriers' systems (webhook) |

**Webhooks (v1.2).** No auth, like `POST /orders` (hackathon simplification; production adds a per-seller signing key). Errors use existing codes: `SELLER_NOT_FOUND`, `ORDER_NOT_FOUND` (no order with that `externalOrderId`), `UNKNOWN_COURIER`, `ORDER_NOT_DELIVERABLE`, `CHAIN_UNAVAILABLE`.

**What `POST /courier/deliveries` does, in order:**

1. Check the order exists and is `created`; check `courierId` is in `COURIERS`.
2. `secret = newReviewPassSecret()`; `commitment = midnight.computeCommitment(secret, sellerKey)`.
3. `midnight.addCommitment(sellerKey, commitment)` → save the `ChainRef`.
4. `cardano.recordDelivery({ sellerKey, orderHash, courierId, deliveredAt })` → save the `ChainRef` (or null).
5. Build the link with `buildReviewLink`, send SMS (mock: keep in memory only), **then discard the secret**.
6. Set status `delivered`; run fraud checks.

**What `POST /reviews` does, in order:**

1. Validate body; compute `reviewHash = hashReview(...)`.
2. `midnight.isReviewRecorded(sellerKey, nullifier, reviewHash)` must be true, else `REVIEW_NOT_ON_LEDGER`.
3. Reject if this nullifier is already in the database (`REVIEW_ALREADY_EXISTS`).
4. Save the review **with its `nullifier`** (returned in `Review`, v1.1). `cardano.archiveReview(...)` → save `ChainRef`.
5. `cardano.upsertBadge(...)` with new totals.

**Error shape (every non-2xx response):**

```json
{ "error": { "code": "ORDER_NOT_FOUND", "message": "No order with that ID." } }
```

---

## 7. Error codes (`ERROR_CODES` in shared)

| Code                    | HTTP | Meaning                                  |
| ----------------------- | ---- | ---------------------------------------- |
| `VALIDATION_FAILED`     | 400  | Body or params failed the zod schema     |
| `SELLER_NOT_FOUND`      | 404  |                                          |
| `SLUG_TAKEN`            | 409  |                                          |
| `ORDER_NOT_FOUND`       | 404  |                                          |
| `ORDER_NOT_DELIVERABLE` | 409  | Order isn't in `created` status          |
| `UNKNOWN_COURIER`       | 403  | `courierId` not in `COURIERS`            |
| `INVALID_PASS`          | 400  | Review pass doesn't match a commitment   |
| `PASS_ALREADY_USED`     | 409  | Nullifier already used                   |
| `REVIEW_NOT_ON_LEDGER`  | 400  | Server can't find the review on Midnight |
| `REVIEW_ALREADY_EXISTS` | 409  |                                          |
| `CHAIN_UNAVAILABLE`     | 503  | A chain call failed; safe to retry       |
| `INTERNAL`              | 500  |                                          |

---

## 8. On-chain data (implemented by P1 and P3, read only through the clients)

### Midnight: `VerifiedBuyers` contract (P1)

Deployed on **Midnight Preview** (v1.1; Preprod is paused, see `contracts/midnight/README.md`). Address `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd`.

Public ledger (anyone can read):

| Field                                                    | Meaning                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `operatorKeyHash`                                        | Hash of the TrustTag operator's secret key; only the operator can register sellers and add commitments |
| `sellers`                                                | Set of registered `sellerKey`s                                                                         |
| `commitments`                                            | Merkle tree of all commitments, `commitment = hash(secret, sellerKey)`                                 |
| `nullifiers`                                             | Set of used nullifiers, `nullifier = hash("trusttag:nullifier", secret)`                               |
| per seller: `deliveryCount`, `reviewCount`, `ratingSum`  | Public counters                                                                                        |
| per review: `(sellerKey, nullifier, reviewHash, rating)` | Public review record, no buyer data                                                                    |

Circuits:

| Circuit                                                                                       | Who calls                           | Checks                                                                            |
| --------------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------- |
| `registerSeller(sellerKey)`                                                                   | operator                            | caller is operator                                                                |
| `addCommitment(sellerKey, commitment)`                                                        | operator                            | caller is operator; seller registered                                             |
| `submitReview(sellerKey, rating, reviewHash)` with private witnesses `secret` and Merkle path | anyone holding a pass               | `hash(secret, sellerKey)` is in `commitments`; nullifier unused; `1 ≤ rating ≤ 5` |
| `computeCommitment(secret, sellerKey)`, `computeNullifier(secret)`                            | pure helpers exported to TypeScript | —                                                                                 |

Private data (never on the public ledger): `secret`, the Merkle path, which commitment was used.

### Cardano (P3), network Preprod

> Not built in v1.1 (see §5). The only Cardano data in v1.1 is the anchor checkpoint in §12.

| Item             | How                                                                                                                                                       | Data                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Delivery receipt | Transaction **signed by the courier wallet**, metadata label `7373`                                                                                       | `{ v: 1, t: "delivery", s: sellerKey, o: orderHash, c: courierId, at: deliveredAt }` |
| Review archive   | Output at `review_vault` script address, inline datum. The validator **always fails on spend**, so it can never be removed                                | `ReviewDatum { seller_key, review_hash, rating, midnight_tx, created_at }`           |
| Badge            | CIP-68 token pair minted under `trust_badge` policy (requires operator signature). Reference token (label 100) held at operator address with inline datum | `BadgeDatum { seller_key, rating_x100, review_count, delivery_count, updated_at }`   |

Only delivery receipts signed by an address in `CARDANO_COURIER_ADDRESSES` count as verified.

---

## 9. Environment variables

The full list with comments is in `.env.example`. Nobody adds a variable without updating `.env.example` and this table in the same PR.

| Variable                                                                                         | Used by                                     | Example                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WEB_BASE_URL`                                                                                   | server                                      | `http://localhost:3000`                                                                                                                                                |
| `SERVER_PORT`                                                                                    | server                                      | `4000`                                                                                                                                                                 |
| `NEXT_PUBLIC_API_URL`                                                                            | web                                         | `http://localhost:4000/api`                                                                                                                                            |
| `DATABASE_URL`                                                                                   | server                                      | `file:./dev.db`                                                                                                                                                        |
| `USE_MOCK_MIDNIGHT` / `NEXT_PUBLIC_USE_MOCK_MIDNIGHT`                                            | server / web                                | `true` / `false` (keep both equal)                                                                                                                                     |
| `USE_MOCK_CARDANO`                                                                               | server                                      | `true` / `false`                                                                                                                                                       |
| `ENABLE_CARDANO` / `NEXT_PUBLIC_ENABLE_CARDANO`                                                  | server / web                                | `true` / `false` (the fail-safe switch; keep both equal)                                                                                                               |
| `MOCK_SMS`                                                                                       | server                                      | `true`                                                                                                                                                                 |
| `MIDNIGHT_NETWORK` / `NEXT_PUBLIC_MIDNIGHT_NETWORK`                                              | midnight-client, anchor                     | `preview` (v1.1)                                                                                                                                                       |
| `MIDNIGHT_INDEXER_URL`, `MIDNIGHT_INDEXER_WS_URL`, `MIDNIGHT_NODE_URL` (+ `NEXT_PUBLIC_` copies) | midnight-client                             | Preview: `https://indexer.preview.midnight.network/api/v4/graphql`, `wss://indexer.preview.midnight.network/api/v4/graphql/ws`, `https://rpc.preview.midnight.network` |
| `PROOF_SERVER_URL` / `NEXT_PUBLIC_PROOF_SERVER_URL`                                              | midnight-client                             | `http://localhost:6300`                                                                                                                                                |
| `MIDNIGHT_CONTRACT_ADDRESS` / `NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS`                            | midnight-client                             | set by P1's deploy script                                                                                                                                              |
| `MIDNIGHT_OPERATOR_SEED`                                                                         | midnight-client (server)                    | **secret**. The contract's operator secret key is the 32 bytes of this seed                                                                                            |
| `CARDANO_NETWORK`                                                                                | cardano-client                              | `preprod`                                                                                                                                                              |
| `BLOCKFROST_PROJECT_ID`                                                                          | cardano-client                              | **secret**                                                                                                                                                             |
| `CARDANO_OPERATOR_MNEMONIC`                                                                      | cardano-client                              | **secret**                                                                                                                                                             |
| `CARDANO_COURIER_MNEMONIC`                                                                       | cardano-client (mock courier signs with it) | **secret**                                                                                                                                                             |
| `CARDANO_COURIER_ADDRESSES`                                                                      | cardano-client                              | comma-separated `addr_test1…`                                                                                                                                          |
| `ENABLE_ANCHOR`                                                                                  | anchor (v1.1)                               | `true` / `false` (optional anchor's fail-safe switch)                                                                                                                  |
| `NEXT_PUBLIC_ENABLE_ANCHOR`                                                                      | web, optional slots only (v1.1)             | `false` (keep equal to `ENABLE_ANCHOR`)                                                                                                                                |
| `NEXT_PUBLIC_ANCHOR_API_URL`                                                                     | web, optional slots only (v1.1)             | `http://localhost:4100`                                                                                                                                                |

The anchor's own settings (`CARDANO_ANCHOR_MNEMONIC`, `ANCHOR_PORT`, `ANCHOR_INTERVAL_MS`, …) are listed in `apps/anchor/README.md`; nothing outside `apps/anchor` reads them.

---

## 10. Ports and fixed constants

| Name                        | Value                                                      |
| --------------------------- | ---------------------------------------------------------- |
| Web                         | 3000                                                       |
| Server                      | 4000                                                       |
| Proof server                | 6300                                                       |
| Anchor proof API (optional) | 4100                                                       |
| Cardano metadata label      | `7373` (delivery receipt), `7374` (anchor checkpoint)      |
| `COURIERS`                  | `[{ id: 'mock-courier-1', name: 'Lanka Express (demo)' }]` |
| Review text length          | 1–1000 characters                                          |
| Seller name length          | 2–60 characters                                            |
| Demo seller                 | slug `nimmis-batiks`, name `Nimmi's Batiks`                |

---

## 11. Change log

| Version | Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Approved by                                       |
| ------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| v1      | Sync 1     | First frozen version                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | all five                                          |
| v1.1    | 2026-12-13 | `Review.nullifier`; `createMidnightReader` / `MidnightReader` / `MidnightReviewRecord` (§4a, #26); browser reads `readSellerState`, `readReviews`, `readSellerOnChain` + `OnChainSellerVerificationData` (§4c); mock-only `GET /dev/midnight-ledger` + `MidnightLedgerSnapshot` (#26); `<ProofStep stage result>` props; Preview URLs and operator-seed note in §9 (#14); Midnight network = Preview; Cardano client marked not built (fields stay, always null); anchor env vars, port and label (§12) | P5 (deadline-day change; posted in `#interfaces`) |
| v1.2    | 2026-12-13 | Webhooks: `OrderEvent`, `DeliveryEvent`, `ExternalOrderId` schemas; `POST /integrations/orders` and `POST /integrations/delivery-events` (§6). Additive only; nothing renamed | P4, with the user's go-ahead (post in `#interfaces`) |

---

## 12. Optional Cardano anchor (P3), v1.1

A separate, removable service (`apps/anchor`) that reads the Midnight review log and writes an hourly Merkle-root fingerprint to Cardano Preprod (metadata label `7374`). Details: `packages/anchor-core/README.md`, `apps/anchor/README.md`.

- **One-way rule:** no core code (server, web pages, midnight-client, shared) imports `@trusttag/anchor-core` or `@trusttag/anchor`. Checked by `pnpm --filter @trusttag/anchor check:one-way`.
- The web shows anchor UI **only** through `apps/web/src/optional` (`<AnchoredBanner />`, `<AnchoredReviewTag />`), which render nothing unless `NEXT_PUBLIC_ENABLE_ANCHOR=true`.
- `<AnchoredReviewTag entry={{ sellerKey, nullifier, reviewHash, rating }} />` is filled from a `Review` (`sellerKey = sellerKeyFromSlug(review.sellerSlug)`).
