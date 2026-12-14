# TrustTag

**Verified, anonymous, undeletable reviews for social-media sellers in Sri Lanka.**

Built on **Midnight** (zero-knowledge privacy), with an optional independent witness on **Cardano**. **Test networks only, no real money.**

> **Demo video:** _link coming soon_

---

## Project Overview

**The problem.** Most small sellers in Sri Lanka sell on Facebook, Instagram and WhatsApp. Buyers can't tell real reviews from fake screenshots, and sellers can delete bad comments. So buyers don't trust them, refuse to pay upfront and insist on cash on delivery. Honest sellers lose sales and carry the risk of returned parcels.

**Our solution.** TrustTag gives each seller one trust link with reviews that only real buyers can leave, that nobody can delete, and that anyone can check:

1. **Verified delivery:** when a courier confirms a delivery, Midnight records a cryptographic commitment. The buyer then gets a private, one-time review link by SMS. The pass sits after `#` in the URL, so opening the link sends it nowhere. On submit it goes once to our proof route, which never stores or logs it. _In the prototype, delivery confirmation is simulated. In production the link is sent at the point of payment (see [Viability & Sustainability](#viability--sustainability))._
2. **Anonymous, one-time review (Midnight):** the buyer proves in zero knowledge that they hold a valid delivery pass for that seller, without revealing which order, phone number or address it came from. A one-time nullifier stops double reviews, and nobody, not even the seller, can delete a review.
3. **Verify independently (in the browser):** any visitor can click **Verify independently** on a trust page. Their browser reads Midnight directly, recounts deliveries and ratings, and re-hashes every review's text, without trusting TrustTag's server.
4. **Optional Cardano witness:** a separate, one-way anchor service regularly fingerprints the whole Midnight review log into one Merkle root and writes it to **Cardano Preprod** transaction metadata (label `7374`). It can be switched off (`ENABLE_ANCHOR=false`) or deleted without affecting the core product.

---

## Key Features

- **Seller sign-up in about 2 minutes:** each seller gets a trust page (`/s/<shop>`) and a dashboard (`/dashboard/<shop>`) for orders, reviews and replies.
- **Delivery-gated reviews:** a review link is sent only after a partner courier confirms delivery, either from the rider app or from the courier's own system.
- **Zero-knowledge reviews on Midnight:** one review per delivery, anonymous, and impossible to edit or delete.
- **Works for every kind of seller:**
  - **Manual (WhatsApp / Facebook Marketplace):** add an order in the dashboard; the rider taps "Delivered".
  - **Connected (own website and courier):** two webhooks, `POST /api/integrations/orders` and `POST /api/integrations/delivery-events`. Orders and deliveries arrive by themselves, and repeats are safe. The dashboard's "Share & connect" tab shows the seller what to send.
- **Share anywhere:** trust link, QR code, a live badge image, a one-line website widget, link previews for WhatsApp and Facebook, and a public read-only reviews API.
- **Verify independently:** browser-side recount against Midnight, plus an optional Cardano Merkle-root anchor with a key-free `anchor:verify` command.
- **Fraud signals:** automatic flags for repeated buyer phones or addresses and sudden bursts of orders.
- **Privacy by design:** buyer phone and address never leave the seller's dashboard (masked for couriers), and reviews carry no order ID.

---

## Target Audience

- **Small social-media sellers** (Facebook, Instagram, WhatsApp, Marketplace): proof they're real, so buyers pay upfront and come back.
- **Buyers:** a quick way to check a seller before paying, and a private way to review without sharing their identity.
- **Bigger online shops:** connect their order and courier systems once; reviews follow every delivery automatically.
- **Couriers:** a value-added service on top of deliveries they already make, through a simple webhook.

---

## Technical Overview

| Area | Technology |
| --- | --- |
| Language and tooling | TypeScript (strict, ES modules), Node.js 22, pnpm workspaces, Vitest, ESLint |
| Web | Next.js (App Router), Tailwind CSS, lucide-react icons |
| Server | Express 4, SQLite via Prisma, zod validation, pino logging |
| Midnight | Compact contract `VerifiedBuyers` (Compact toolchain 0.37.0), Midnight.js 6.0.0, local proof server 9.0.2, **Midnight Preview** |
| Cardano (optional) | Merkle-root anchor in tx metadata on **Cardano Preprod**, via Koios (default) or Blockfrost |
| Deployment | Docker Compose: mock by default, plus `real` and `anchor` profiles |

### How Midnight is integrated

- **Contract:** `contracts/midnight` (`VerifiedBuyers`) stores seller keys, delivery commitments, used nullifiers, public counters and review hashes.
- **Client:** `packages/midnight-client` gives the server `registerSeller`, `addCommitment` and `submitReviewServerSide`, and gives the browser read-only access.
- **Server:** on each delivery, the server makes a one-time secret, records its commitment on Midnight, texts the buyer the link, and forgets the secret. When the buyer submits, the server makes the zero-knowledge proof for them and never stores the pass.
- **Browser:** the trust page's **Verify independently** reads Midnight directly from the visitor's browser.

### How Cardano is integrated (optional, one-way)

`apps/anchor` reads the Midnight review log, computes a Merkle root (`packages/anchor-core`) and writes it to Cardano Preprod metadata (label `7374`). Anyone can re-check a checkpoint with `anchor:verify`, without keys. Core code never imports the anchor; `check:one-way` enforces this.

### Architecture and privacy

```mermaid
flowchart LR
  subgraph people["People and their systems"]
    direction TB
    seller["Seller<br/>dashboard"]
    shop["Shop system<br/>webhook"]
    courier["Courier<br/>rider app or webhook"]
    buyer["Buyer<br/>one-time SMS link"]
    shopper["Shopper<br/>trust page and widget"]
  end

  subgraph core["TrustTag core: Midnight only"]
    direction TB
    web["apps/web<br/>Next.js"]
    server["apps/server<br/>Express + SQLite<br/>phone and address stay here"]
    client["packages/midnight-client"]
    contract[("VerifiedBuyers<br/>Compact ZK contract<br/>Midnight Preview")]
  end

  subgraph witness["Optional witness: Cardano Preprod"]
    direction TB
    anchor["apps/anchor<br/>Merkle root of the review log"]
    cardano[("Cardano<br/>metadata label 7374")]
  end

  seller --> web
  buyer --> web
  shopper --> web
  shop -- "new order" --> server
  courier -- "delivered" --> server
  web -- "REST /api" --> server
  server --> client
  client -- "ZK proofs" --> contract
  web -. "Verify independently" .-> contract
  contract -. "read only" .-> anchor
  anchor --> cardano

  classDef person fill:#FFF7E6,stroke:#E0A526,stroke-width:2px,color:#15201F
  classDef app fill:#E3EFEE,stroke:#0F5C5C,stroke-width:2px,color:#15201F
  classDef chain fill:#0F5C5C,stroke:#0B4545,stroke-width:2px,color:#FFFFFF
  classDef optional fill:#F6F8F7,stroke:#8A9896,stroke-width:1px,stroke-dasharray:4 3,color:#15201F
  class seller,shop,courier,buyer,shopper person
  class web,server,client app
  class contract chain
  class anchor,cardano optional
  style people fill:#FFFDF8,stroke:#E0A526
  style core fill:#FFFFFF,stroke:#0F5C5C,stroke-width:2px
  style witness fill:#FAFBFB,stroke:#8A9896,stroke-dasharray:4 3
```

Solid arrows are the core product. Dashed arrows are reads only: shoppers' browsers recount reviews straight from Midnight, and the optional Cardano anchor only reads Midnight and can be switched off.

- **What goes on-chain:** seller key (`sha256(slug)`), delivery commitments, used nullifiers, public counters (`deliveryCount`, `reviewCount`, `ratingSum`), and review hashes (`sha256(slug|rating|text)`). On Cardano (optional): only the hourly Merkle root, review count, and Midnight block height.
- **What NEVER goes on-chain:** buyer name, phone number, delivery address, order ID, review pass secret, or which delivery produced which review.
- **One-way anchor rule:** Nothing in the core product may import `@trusttag/anchor-core` or `@trusttag/anchor`. Enforced automatically by `pnpm --filter @trusttag/anchor check:one-way`.

---

## Live Testnet Deployments

Judges and reviewers can inspect and verify our live testnet records directly (no wallets or API keys required):

| Component | Network | Record |
| --- | --- | --- |
| `VerifiedBuyers` contract | **Midnight Preview** | Address: `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd`<br>Deploy tx: `00c349373546afc7ead4803246ba6acb34ee4dedb629af74ee23304f7af3c13d8e` |
| Cardano anchor checkpoint | **Cardano Preprod** | Tx: [`9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a`](https://preprod.cexplorer.io/tx/9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a)<br>Anchors Midnight Preview block `529676`, 38 reviews (metadata label `7374`) |

### Verify the live checkpoint yourself (zero keys needed)

```bash
pnpm install
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:verify -- --tx 9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a
```

The variables override a local .env, which may have the Cardano anchor switched off.

This command fetches the checkpoint from Cardano Preprod (via Koios Preprod), re-reads P1's contract state at Midnight Preview block `529676` via Midnight's public GraphQL indexer, recomputes the Merkle root, and confirms they match.

---

## Viability & Sustainability

- **Adoption path:** start with Sri Lanka's social-media sellers, who need trust most and already share links on WhatsApp and Facebook. Each trust link, badge and widget is free marketing that brings in the next seller.
- **Courier partnerships:** couriers already confirm deliveries and collect cash on delivery. One webhook turns that into verified reviews, a feature they can offer their sellers.
- **Business model (planned):** free for small sellers; paid plans for shops that want integrations, analytics and a branded widget; per-delivery fees from courier partners.
- **Low running cost:** a small Node server and SQLite (easy to move to Postgres), with Midnight for proofs. The optional Cardano anchor is one transaction per checkpoint.
- **Maintainable:** typed shared contracts (`packages/shared`, `docs/INTERFACES.md`), tests in every package, CI on every pull request, and Docker for one-command setup.
- **Review link at the point of payment (future):** in the prototype, the courier step that triggers the review link is simulated and not locked down, so a seller could in principle mark their own orders delivered. In production, the link will be sent only when an independent party confirms the buyer has paid: the payment provider for prepaid orders, or the courier when it collects cash on delivery. The seller never controls when a link goes out, and every fake review would cost a real, paid-for order.
- **Next steps:** the payment-triggered review link above (payment-gateway and courier cash-on-delivery webhooks with signed keys), seller login, ready-made Shopify, WooCommerce and courier connectors, real SMS delivery, then Midnight mainnet when available.

---

## Setup Instructions

> **Running on live Midnight:** TrustTag's contract is deployed on **Midnight Preview**, and reviews there use real zero-knowledge proofs. To run the server against it, set in `.env`:
> 1. `USE_MOCK_MIDNIGHT=false` and `NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false`
> 2. `MIDNIGHT_OPERATOR_SEED`: the 64-hex operator seed the contract was deployed with. To use your own wallet, [deploy your own contract](contracts/midnight/README.md#deploying-task-7).
>
> Both are required: without the seed, the server won't start in live mode. Reading Midnight (**Verify independently**, `anchor:verify`) never needs a seed.
>
> **Just want to try it?** The default quick start needs no wallet or seed. It runs the full flow locally against a simulated Midnight ledger.

### Option A: Docker (fastest)

Requires Docker (or OrbStack / Docker Desktop) with Compose v2. No `.env` file or secrets are needed for mock mode.

```bash
# Default mock mode (website on :3000, demo shop on :3001, demo courier on :3002, API on :4000, demo seller auto-seeded):
docker compose up --build

# Mock mode + optional Cardano anchor API (port :4100):
NEXT_PUBLIC_ENABLE_ANCHOR=true docker compose --profile anchor up --build

# Real Midnight Preview mode (set MIDNIGHT_OPERATOR_SEED in .env or shell; 4–6 GB RAM recommended):
USE_MOCK_MIDNIGHT=false NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false COMPILE_MIDNIGHT_KEYS=true \
  SEED_DEMO_DATA=false docker compose --profile real up --build

# Real Midnight Preview + real Cardano Preprod anchor (also set CARDANO_ANCHOR_MNEMONIC in .env):
USE_MOCK_MIDNIGHT=false NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false COMPILE_MIDNIGHT_KEYS=true \
  SEED_DEMO_DATA=false ENABLE_ANCHOR=true NEXT_PUBLIC_ENABLE_ANCHOR=true USE_MOCK_CARDANO=false \
  docker compose --profile real --profile anchor up --build

# Stop all services:
docker compose --profile real --profile anchor down
```

| Service | URL | Notes |
| --- | --- | --- |
| Website | http://localhost:3000 | Start at `/demo` (presenter guide) · Demo seller trust page: `/s/nimmis-batiks` |
| Demo shop | http://localhost:3001 | Demo only: the connected seller's own website, separate from TrustTag |
| Demo courier | http://localhost:3002 | Demo only: the courier's own delivery tracking, separate from TrustTag |
| Server API | http://localhost:4000/api | Health check: `/api/health` |
| Anchor proof API (`--profile anchor`) | http://localhost:4100 | Health check: `/health` · Latest checkpoint: `/checkpoints/latest` |
| Proof server (`--profile real`) | http://localhost:6300 | Midnight `proof-server:9.0.2` (bound to `127.0.0.1`) |

> **First run in real mode:** `COMPILE_MIDNIGHT_KEYS=true` installs Compact `0.37.0` and builds proving keys inside the image (~2–4 min, cached afterwards). The first operator wallet sync on Midnight Preview takes ~15 min and is persisted in the `trusttag-wallet-state` volume so later restarts take ~8 s.

### Option B: Run locally (without Docker)

**Requirements:** Node.js **22** and **pnpm** (via `corepack enable`). On Windows, use WSL2 Ubuntu for Midnight's Compact toolchain. Docker is needed only for the proof server in real mode.

```bash
# 1. Install and build
pnpm install
pnpm build

# 2. Settings: copy the example (mock Midnight and the demo SMS inbox are on by default)
cp .env.example .env

# 3. Database
pnpm --filter @trusttag/server db:push

# 4. Run the API (port 4000), the website (port 3000), the demo shop (port 3001)
#    and the demo courier (port 3002), each in its own terminal
pnpm --filter @trusttag/server dev
pnpm --filter @trusttag/web dev
pnpm --filter @trusttag/demo-shop dev
pnpm --filter @trusttag/demo-courier dev

# 5. Create the two demo sellers, then open http://localhost:3000/demo
pnpm --filter @trusttag/server demo:setup
```

**Real Midnight Preview (optional):** set `USE_MOCK_MIDNIGHT=false`, `NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false` and `MIDNIGHT_OPERATOR_SEED` (the contract's operator seed, see above) in `.env`. Then:
- start the proof server with `pnpm proof-server`
- run `pnpm --filter @trusttag/midnight-client wallet:sync` once (about 15 minutes; it prints `WALLET READY`)
- start the server as above

Each on-chain step then takes about 30 s.

### Test

```bash
pnpm test        # builds, then runs every package's tests
pnpm lint
pnpm typecheck

# End-to-end check against a running server (seller → order → delivery → review → trust page)
pnpm --filter @trusttag/server demo:check

# Verify the one-way anchor boundary (0 core → anchor imports)
pnpm --filter @trusttag/anchor check:one-way
```

### Try the demo

Open **`/demo`** on the website. It's a presenter guide with two sellers:

| Seller | Story | Pages |
| --- | --- | --- |
| **Amaya's Cakes** (manual) | Takes orders on WhatsApp; adds them in the dashboard; the rider taps Delivered | `/dashboard/amayas-cakes` → `/rider` → `/dev/sms` → `/s/amayas-cakes` |
| **Nimmi's Batiks** (connected) | Own website and courier; nobody touches TrustTag | Demo shop, http://localhost:3001 (Buy now) → `/dashboard/nimmis-batiks` (appears by itself) → Demo courier, http://localhost:3002 (Mark delivered) → `/dev/sms` |

`/dev/sms` is a demo phone inbox; real buyers get a normal SMS. Without a browser, `pnpm --filter @trusttag/server webhook:demo -- --seller nimmis-batiks` plays the shop and the courier from the terminal.

### Optional: the Cardano anchor

Uses **Koios Preprod** by default (free, no account or API key needed, since Blockfrost closed new sign-ups) and automatically switches to **Blockfrost** if `BLOCKFROST_PROJECT_ID` is set.

```bash
# Offline mock mode (no blockchain needed):
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=true USE_MOCK_CARDANO=true \
  pnpm --filter @trusttag/anchor anchor:once

# Live Midnight Preview -> mock Cardano:
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=false USE_MOCK_CARDANO=true \
  pnpm --filter @trusttag/anchor anchor:once

# Start hourly anchor service + read-only proof API (port 4100).
# Publishes to Cardano Preprod, so it needs a funded test wallet (see the setup guide below):
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=false USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:start
```

The variables are needed because `.env.example` switches the anchor off and the mocks on.

**Full setup, including a test wallet:** [`apps/anchor/README.md`](apps/anchor/README.md#set-up-from-scratch).

See [`apps/anchor/README.md`](apps/anchor/README.md) and [`contracts/midnight/README.md`](contracts/midnight/README.md) for environment variables and network setup. **Never commit `.env`, mnemonics, or seeds.**

---

## Repository Structure

```text
TrustTag/
├── contracts/
│   └── midnight/                 # P1 · Compact ZK contract (VerifiedBuyers), tests & Preview deploy
├── packages/
│   ├── shared/                   # P5 · Zod schemas, hash helpers, constants, error codes
│   ├── midnight-client/          # P2 · TypeScript Midnight client, browser prover & mock
│   └── anchor-core/              # P3 · Pure Merkle root, inclusion proofs & checkpoint schema
├── apps/
│   ├── server/                   # P4 · REST API, SQLite/Prisma DB, mock courier & SMS, fraud flags
│   ├── web/                      # P5 · Next.js frontend (P2: proof step, P3: VerifyPanel & optional/)
│   ├── demo-shop/                # Demo only: the seller's own website (port 3001)
│   ├── demo-courier/             # Demo only: the courier's own delivery tracking (port 3002)
│   └── anchor/                   # P3 · Optional Cardano Preprod anchor service, HTTP proof API & CLI
├── docs/
│   ├── INTERFACES.md             # Contract between all packages (types, routes, hashes, env vars)
│   ├── ARCHITECTURE.md           # System design and privacy rules
│   ├── DEMO_SCRIPT.md            # 3-minute hackathon demo script
│   ├── DECISIONS.md              # Architecture decision log
│   └── TEAM_WORKFLOW.md          # Phases, sync points, Git and interface-change process
├── Dockerfile                    # Multi-stage Node 22 build (optional Compact key compile)
├── docker-compose.yml            # Mock default, plus optional `real` and `anchor` profiles
└── LICENSE                       # Apache License 2.0
```

## License

TrustTag is open source under the [Apache License 2.0](LICENSE).
