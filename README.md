# TrustTag

**Verified, anonymous, undeletable reviews for social-media sellers in Sri Lanka.**

Built on **Midnight** (zero-knowledge privacy), with an optional independent witness on **Cardano**. **Test networks only, no real money.**

## ▶️ Demo video

[![Watch the TrustTag demo on YouTube](https://img.youtube.com/vi/vgLAUTQOeG8/hqdefault.jpg)](https://youtu.be/vgLAUTQOeG8)

**[Watch the demo on YouTube →](https://youtu.be/vgLAUTQOeG8)**

---

## Project Overview

**The problem.** Most small sellers in Sri Lanka sell on Facebook, Instagram and WhatsApp. Buyers can't tell real reviews from fake screenshots, and sellers can delete bad comments. So buyers don't trust them, refuse to pay upfront and insist on cash on delivery. Honest sellers lose sales and carry the risk of returned parcels.

**Our solution.** TrustTag gives each seller one trust link with reviews that only real buyers can leave, that nobody can delete, and that anyone can check:

1. **Verified delivery:** when a courier confirms a delivery, Midnight records a cryptographic commitment. The buyer then gets a private, one-time review link by SMS. The pass sits after `#` in the URL, so opening the link sends it nowhere. On submit it goes once to our proof route, which never stores or logs it. _In the prototype, delivery confirmation is simulated. In production the link is sent at the point of payment (see [Viability & Sustainability](#viability--sustainability))._
2. **Anonymous, one-time review (Midnight):** the buyer proves in zero knowledge that they hold a valid delivery pass for that seller, without revealing which order, phone number or address it came from. A one-time nullifier stops double reviews, and nobody, not even the seller, can delete a review.
3. **Verify independently (in the browser):** any visitor can click **Verify independently** on a trust page. Their browser reads Midnight directly, recounts deliveries and ratings, and re-hashes every review's text, without trusting TrustTag's server.
4. **Optional Cardano witness:** a separate, one-way service writes a fingerprint (Merkle root) of the Midnight review log to **Cardano Preprod**, so anyone can later prove the log wasn't rewritten. The core product works without it (see [How Cardano is integrated](#how-cardano-is-integrated-optional-one-way)).

---

## Key Features

- **Seller sign-up in about 2 minutes:** each seller gets a trust page (`/s/<shop>`) and a dashboard (`/dashboard/<shop>`) for orders, reviews and replies.
- **Delivery-gated reviews:** a review link is sent only after a partner courier confirms delivery, either from the rider app or from the courier's own system.
- **Zero-knowledge reviews on Midnight:** one review per delivery, anonymous, and impossible to edit or delete.
- **Works for every kind of seller:**
  - **Manual (WhatsApp / Facebook Marketplace):** add an order in the dashboard; the rider taps "Delivered".
  - **Connected (own website and courier):** two webhooks, `POST /api/integrations/orders` and `POST /api/integrations/delivery-events`. Orders and deliveries arrive by themselves, and repeats are safe. The dashboard's "Share & connect" tab shows the seller what to send.
- **Share anywhere:** trust link, QR code, a live badge image, a one-line website widget, link previews for WhatsApp and Facebook, and a public read-only reviews API.
- **Verify independently:** any visitor's browser recounts the reviews straight from Midnight; the optional Cardano checkpoint can be re-checked with one key-free command.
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

`apps/anchor` reads the Midnight review log, computes a Merkle root (`packages/anchor-core`) and writes it to Cardano Preprod metadata (label `7374`). It runs hourly by default, can be switched off (`ENABLE_ANCHOR=false`) or deleted without affecting the core product, and anyone can re-check a checkpoint with `anchor:verify`, without keys (see [Live Testnet Deployments](#live-testnet-deployments)). Core code never imports the anchor; `check:one-way` enforces this.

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

The variables override your `.env`, where the Cardano anchor is off by default.

This command fetches the checkpoint from Cardano Preprod (via Koios Preprod), re-reads our contract's state at Midnight Preview block `529676` via Midnight's public GraphQL indexer, recomputes the Merkle root, and confirms they match.

---

## Viability & Sustainability

- **Adoption path:** start with Sri Lanka's social-media sellers, who need trust most and already share links on WhatsApp and Facebook. Each trust link, badge and widget is free marketing that brings in the next seller.
- **Courier partnerships:** couriers already confirm deliveries and collect cash on delivery. One webhook turns that into verified reviews, a feature they can offer their sellers.
- **Business model (planned):** free for small sellers; paid plans for shops that want integrations, analytics and a branded widget; per-delivery fees from courier partners.
- **Low running cost:** a small Node server and SQLite (easy to move to Postgres), with Midnight for proofs. The optional Cardano anchor is one transaction per checkpoint.
- **Maintainable:** typed shared contracts (`packages/shared`, `docs/INTERFACES.md`), tests in every package, CI on every pull request, and a Docker setup.
- **Review link at the point of payment (future):** in the prototype, the courier step that triggers the review link is simulated and not locked down, so a seller could in principle mark their own orders delivered. In production, the link will be sent only when an independent party confirms the buyer has paid: the payment provider for prepaid orders, or the courier when it collects cash on delivery. The seller never controls when a link goes out, and every fake review would cost a real, paid-for order.
- **Next steps:** the payment-triggered review link above (payment-gateway and courier cash-on-delivery webhooks with signed keys), seller login, ready-made Shopify, WooCommerce and courier connectors, real SMS delivery, then Midnight mainnet when available.

---

## Setup Instructions

> **Run it on real Midnight Preview:** writing to Midnight (new sellers, deliveries, reviews) needs the wallet that deployed the contract, and ours is private. So you deploy **your own copy** of the contract with your own free test wallet. One script does it: see [Run on real Midnight Preview (your own wallet)](#run-on-real-midnight-preview-your-own-wallet). Reading Midnight (**Verify independently**, `anchor:verify`) never needs a wallet.
>
> **Just want a quick look first?** Option A or B below runs the full flow in mock mode (a simulated Midnight ledger, no wallet).
>
> **Finding your way:** after setup, open http://localhost:3000/demo. The **Open the demo guide** button at the bottom of every page leads there; the top bar has **Rider app**, **Demo SMS** (the demo phone inbox) and **Demo guide**.

### Option A: Docker (fastest)

Requires Docker (or OrbStack / Docker Desktop) with Compose v2. No `.env` file or secrets are needed for mock mode.

```bash
# Default mock mode (website on :3000, demo shop on :3001, demo courier on :3002, API on :4000, demo seller auto-seeded):
docker compose up --build

# Real Midnight Preview mode (first run the real-Midnight setup script below, so .env has your own seed and contract; 4–6 GB RAM recommended).
# Then create the demo sellers: docker compose exec server pnpm --filter @trusttag/server demo:setup
USE_MOCK_MIDNIGHT=false NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false COMPILE_MIDNIGHT_KEYS=true \
  SEED_DEMO_DATA=false docker compose --profile real up --build

# Stop all services:
docker compose --profile real down
```

| Service | URL | Notes |
| --- | --- | --- |
| Website | http://localhost:3000 | Start at `/demo` (presenter guide) · Demo seller trust page: `/s/nimmis-batiks` |
| Demo shop | http://localhost:3001 | Demo only: the connected seller's own website, separate from TrustTag |
| Demo courier | http://localhost:3002 | Demo only: the courier's own delivery tracking, separate from TrustTag |
| Server API | http://localhost:4000/api | Health check: `/api/health` |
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

### Run on real Midnight Preview (your own wallet)

**Needs:** Linux, macOS or Windows with WSL2 (Ubuntu); Node.js 22 and pnpm (`corepack enable`); Docker running; `curl` and `openssl`. **Time:** about 30–45 minutes the first time, mostly waiting.

<details>
<summary><b>On Windows: set up WSL2 first</b> (one time, about 10–15 minutes)</summary>

Midnight's Compact toolchain runs only on Linux or macOS, so on Windows everything below runs inside **WSL2** (Ubuntu), which is built into Windows 10/11.

1. Open **PowerShell as Administrator** and run `wsl --install -d Ubuntu`. Restart the PC when asked, then open **Ubuntu** from the Start menu and create a username and password.
2. Install **Docker Desktop** for Windows. In Docker Desktop → **Settings → Resources → WSL integration**, switch on **Ubuntu**.
3. In the **Ubuntu** window, install Node.js 22 and pnpm:
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.bashrc
   nvm install 22
   corepack enable
   ```
4. Still in Ubuntu, clone the repo into your Linux home folder (faster than `/mnt/c`) and go into it:
   ```bash
   cd ~ && git clone https://github.com/CoinCeylon/TrustTag.git && cd TrustTag
   ```
5. Continue with step 1 below, in the same Ubuntu window. The website still opens in your normal Windows browser at http://localhost:3000.

Don't use Git Bash or PowerShell for the steps below: the script stops with a message if you do.
</details>

**1. Run the setup script** from the repo root:

```bash
bash apps/server/scripts/midnight-setup.sh
```

It runs these steps in order and stops with a clear message if one fails:

1. `pnpm install`, `pnpm build`, creates `.env` from `.env.example` (Preview URLs already set) and the database.
2. Installs the Compact toolchain 0.37.0 if needed and compiles the contract's proving keys.
3. Creates **your wallet seed** in `.env` (never printed) and switches `.env` to real Midnight.
4. Starts the Midnight proof server (Docker, port 6300).
5. Deploys your contract. **Here you act once:** it prints `Operator address: mn_addr_preview1…`. Copy that address, open **https://faucet.preview.midnight.network/**, paste it and request test tNIGHT (free). Leave the script running: it waits for the funds, deploys, and saves `MIDNIGHT_CONTRACT_ADDRESS` in `.env`.
6. Syncs the wallet (about 15 minutes the first time; ends with `WALLET READY`).

**2. Start TrustTag**, each command in its own terminal:

```bash
pnpm --filter @trusttag/server dev
pnpm --filter @trusttag/web dev
pnpm --filter @trusttag/demo-shop dev
pnpm --filter @trusttag/demo-courier dev
```

**3. Wait for the server log `Operator wallet ready`**, then create the two demo sellers (about 30 s each on Midnight) and open **http://localhost:3000/demo**:

```bash
pnpm --filter @trusttag/server demo:setup
```

`http://localhost:4000/api/health` now shows `"midnight":"real"`. Each step that writes to Midnight (new seller, delivery, review) takes about 25–30 s, because it is proved and confirmed on Midnight Preview. **Verify independently** on a trust page reads your contract straight from the Midnight indexer.

<details>
<summary><b>The same steps by hand</b> (if you prefer not to run the script)</summary>

```bash
pnpm install && pnpm build
cp .env.example .env
pnpm --filter @trusttag/server db:push

# Compact toolchain + proving keys
curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.3/compact-installer.sh | sh
compact update 0.37.0
pnpm --filter @trusttag/midnight-contract compile

# Your wallet seed (keep .env private), and real mode
echo "MIDNIGHT_OPERATOR_SEED=$(openssl rand -hex 32)" >> .env
# then edit .env: USE_MOCK_MIDNIGHT=false and NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false

# Proof server (leave running in its own terminal)
pnpm proof-server

# Deploy: paste the printed "Operator address" into https://faucet.preview.midnight.network/
pnpm --filter @trusttag/midnight-contract run deploy

# Optional check (proof server, contract, seed, keys), then sync the wallet
pnpm --filter @trusttag/midnight-client check:preview
pnpm --filter @trusttag/midnight-client wallet:sync
```

Then continue with steps 2–3 above.
</details>

**If something goes wrong**

| What you see | What to do |
| --- | --- |
| The deploy keeps waiting after printing the address | Check you requested tNIGHT for exactly that address. After the funds arrive, the wallet needs a few minutes to build up DUST (the fee token). |
| "TrustTag's Midnight wallet is still starting up" | The server's wallet is still syncing. Wait for `Operator wallet ready`, then try again. |
| "Midnight is slow to confirm. It may still go through" | Wait 30 s and refresh; don't submit the same review link twice. |
| "The proof server did not start" | Start Docker, then run the script again (it keeps your seed; re-running deploys a new contract). |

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
│   ├── midnight-client/          # P2 · TypeScript Midnight client (server operator, browser reads) & mock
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
