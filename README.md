# TrustTag

**Verified, anonymous, undeletable reviews for social-media sellers in Sri Lanka.**

Social-media buyers on Facebook, Instagram, and WhatsApp have no reliable way to tell real customer reviews from fake screenshots—and sellers can delete bad reviews at will. **TrustTag** fixes this with zero-knowledge privacy on **Midnight** and an optional independent witness on **Cardano**:

1. **Verified delivery:** A seller ships through a partner courier. When the courier confirms delivery, Midnight records a cryptographic commitment and the buyer receives a private one-time review link (`#pass=…` stays in the URL fragment, so opening the link sends it nowhere; on submit it goes once to our proof route, which never stores or logs it).
2. **Anonymous, one-time review (Midnight):** The buyer submits a zero-knowledge proof that they hold a valid delivery pass for that seller—without revealing which order, phone number, or address it came from. A one-time nullifier stops double-reviewing, and nobody (not even the seller) can delete a review.
3. **Verify independently (in the browser):** Any visitor on a seller's trust page can click **Verify independently** to read Midnight directly from their browser, recount deliveries and ratings, and re-hash every review's text—without trusting TrustTag's server.
4. **Optional Cardano witness:** A standalone, one-way anchor service periodically fingerprints the entire Midnight review log into a single Merkle root and writes it to **Cardano Preprod** transaction metadata (label `7374`). It can be switched off with `ENABLE_ANCHOR=false` or deleted completely without affecting the core product.

Built for **UniHack 2026** by a team of five. **Test networks only — no real money.**

---

## Live Testnet Deployments

Judges and reviewers can inspect and verify our live testnet records directly (no wallets or API keys required):

| Component | Network | Record |
| --- | --- | --- |
| `VerifiedBuyers` contract | **Midnight Preview** | Address: `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd`<br>Deploy tx: `00c349373546afc7ead4803246ba6acb34ee4dedb629af74ee23304f7af3c13d8e` |
| Cardano anchor checkpoint | **Cardano Preprod** | Tx: [`a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6`](https://preprod.cexplorer.io/tx/a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6)<br>Anchors Midnight Preview block `517772` (metadata label `7374`) |

### Verify the live checkpoint yourself (zero keys needed)

```bash
pnpm install
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build
pnpm --filter @trusttag/anchor anchor:verify -- --tx a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6
```

This command fetches the checkpoint from Cardano Preprod (via Koios Preprod), re-reads P1's contract state at Midnight Preview block `517772` via Midnight's public GraphQL indexer, recomputes the Merkle root, and confirms they match.

---

## Architecture & Privacy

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
│   └── anchor/                   # P3 · Optional Cardano Preprod anchor service, HTTP proof API & CLI
├── docs/
│   ├── INTERFACES.md             # Contract between all packages (types, routes, hashes, env vars)
│   ├── ARCHITECTURE.md           # System design and privacy rules
│   ├── DEMO_SCRIPT.md            # 3-minute hackathon demo script
│   ├── DECISIONS.md              # Architecture decision log
│   └── TEAM_WORKFLOW.md          # Phases, sync points, Git and interface-change process
├── Dockerfile                    # Multi-stage Node 22 build (optional Compact key compile)
└── docker-compose.yml            # Mock default, plus optional `real` and `anchor` profiles
```

---

## Quick Start

### Run with Docker (fastest)

Requires Docker (or OrbStack / Docker Desktop) with Compose v2. No `.env` file or secrets are needed for mock mode.

```bash
# Default mock mode (website on :3000, API on :4000, demo seller auto-seeded):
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
| Website | http://localhost:3000 | Demo seller trust page: `/s/nimmis-batiks` · Demo shop: `/demo-shop` |
| Server API | http://localhost:4000/api | Health check: `/api/health` |
| Anchor proof API (`--profile anchor`) | http://localhost:4100 | Health check: `/health` · Latest checkpoint: `/checkpoints/latest` |
| Proof server (`--profile real`) | http://localhost:6300 | Midnight `proof-server:9.0.2` (bound to `127.0.0.1`) |

> **First run in real mode:** `COMPILE_MIDNIGHT_KEYS=true` installs Compact `0.37.0` and builds proving keys inside the image (~2–4 min, cached afterwards). The first operator wallet sync on Midnight Preview takes ~15 min and is persisted in the `trusttag-wallet-state` volume so later restarts take ~8 s.

### Run locally (without Docker)

**Requirements:** Node.js **22** and **pnpm** (Windows users should develop inside WSL2 Ubuntu for Midnight's Compact toolchain and proof server).

```bash
pnpm install

# Build shared workspace packages
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build

# Run tests
pnpm --filter @trusttag/shared test
pnpm --filter @trusttag/midnight-contract test
pnpm --filter @trusttag/anchor-core test
pnpm --filter @trusttag/anchor test

# Verify the one-way anchor boundary (0 core -> anchor imports)
pnpm --filter @trusttag/anchor check:one-way
```

### Running the optional Cardano anchor

Uses **Koios Preprod** by default (free, no account or API key needed, since Blockfrost closed new sign-ups) and automatically switches to **Blockfrost** if `BLOCKFROST_PROJECT_ID` is set.

```bash
# Offline mock mode (no blockchain needed):
USE_MOCK_MIDNIGHT=true USE_MOCK_CARDANO=true pnpm --filter @trusttag/anchor anchor:once

# Live Midnight Preview -> mock Cardano:
USE_MOCK_CARDANO=true pnpm --filter @trusttag/anchor anchor:once

# Start hourly anchor service + read-only proof API (port 4100):
pnpm --filter @trusttag/anchor anchor:start
```

See [`apps/anchor/README.md`](apps/anchor/README.md) and [`contracts/midnight/README.md`](contracts/midnight/README.md) for environment variables and network setup. **Never commit `.env`, mnemonics, or seeds.**

---

## Team Roles

| Role | Focus | Owned Folders |
| --- | --- | --- |
| **P1** | Midnight Contract Lead | `contracts/midnight` |
| **P2** | Privacy Flow Lead | `packages/midnight-client`, web proof step |
| **P3** | Trust & Verification Lead | Web `VerifyPanel`, `packages/anchor-core`, `apps/anchor`, `apps/web/src/optional` |
| **P4** | Server & Integration Lead | `apps/server`, root config, CI |
| **P5** | Product, Frontend & Shared Contracts | `packages/shared`, `docs/`, rest of `apps/web` |

---

## Documentation

- [`docs/INTERFACES.md`](docs/INTERFACES.md) — shared types, hash helpers, API routes, and env vars
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — data flow and privacy boundaries
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — 3-minute live demo walkthrough
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — technical decisions log
- [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md) — repository rules for AI coding assistants
