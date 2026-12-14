# apps/anchor · `@trusttag/anchor`

**Owner: P3 · Trust and Verification Lead.** Part of the **optional** Cardano anchor.

Reads the public review log from Midnight, computes a Merkle root with `@trusttag/anchor-core`, and checkpoints it to Cardano Preprod as transaction metadata (label `7374`). Also exposes an optional read-only HTTP API for inclusion proofs and provides the standalone `anchor:verify` verifier.

> **One-way rule.** This app only reads from Midnight. Nothing in the core product imports it; setting `ENABLE_ANCHOR=false` or deleting this folder leaves the product untouched. Run `pnpm --filter @trusttag/anchor check:one-way` to verify.

## Live deployment (Midnight Preview → Cardano Preprod)

| Item | Value |
| --- | --- |
| Midnight network | `preview` |
| Midnight contract | `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd` |
| Cardano network | `preprod` (via Koios Preprod; Blockfrost also supported if `BLOCKFROST_PROJECT_ID` is set) |
| Anchor Preprod address | `addr_test1qrqp9m3e226vntn67fsqufgam9xy6llf6drkcs80yh9hxnwpdethfknpup5vq9h9wrz5efypvxaftsxwrg3w45k3vj5q060v27` |
| Latest checkpoint (13 Dec 2026) | [`9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a`](https://preprod.cexplorer.io/tx/9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a): Midnight block `529676`, 38 reviews |
| First checkpoint | [`a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6`](https://preprod.cexplorer.io/tx/a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6): Midnight block `517772`, 0 reviews |

Anyone can verify the latest checkpoint with zero API keys and zero wallets:

```bash
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:verify -- --tx 9a29d2faed83f67251a9e8d30f3eb981c1186b186b22378ffd8bed89bbd7e67a
```

> **Both switches must be on.** If `ENABLE_CARDANO` or `ENABLE_ANCHOR` is `false`, the anchor is off, and `anchor:verify` prints `VERIFICATION FAILED` even for a valid checkpoint. `.env.example` sets both to `false`, so a copied `.env` switches the anchor off unless you override it as above.

## Set up from scratch

Only needed to **publish** checkpoints. Verifying needs no wallet.

1. Install and build, from the repo root:

   ```bash
   pnpm install
   pnpm build
   ```

2. Create a Cardano Preprod test wallet, and copy the two values it prints (`CARDANO_ANCHOR_ADDRESS` and `CARDANO_ANCHOR_MNEMONIC`) into the repo-root `.env`. The mnemonic is a secret: never commit or share it.

   ```bash
   pnpm --filter @trusttag/anchor anchor:wallet -- --new
   ```

3. Get free test ADA from the [Cardano testnet faucet](https://docs.cardano.org/cardano-testnets/tools/faucet). Choose **Preprod** and paste the `addr_test1…` address.
4. In `.env`, set:

   ```bash
   ENABLE_CARDANO=true
   ENABLE_ANCHOR=true
   USE_MOCK_CARDANO=false
   USE_MOCK_MIDNIGHT=false
   ```

5. Publish one checkpoint, then verify the Cardano transaction ID it prints:

   ```bash
   pnpm --filter @trusttag/anchor anchor:once
   pnpm --filter @trusttag/anchor anchor:verify -- --tx <cardanoTxId>
   ```

## Cardano provider note (Koios + Blockfrost)

Blockfrost closed new sign-ups ahead of its December 2026 shutdown. `apps/anchor` therefore supports both providers automatically:
- If `BLOCKFROST_PROJECT_ID` is set, it uses **Blockfrost** (`BlockfrostProvider`).
- Otherwise, it uses **Koios Preprod** (`KoiosProvider('preprod')`), which requires no account or API key.

Test networks only: `networkId` is hard-coded to `0` (Cardano Preprod) and any non-`preprod` `CARDANO_NETWORK` value is rejected.

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `ENABLE_ANCHOR` | `true` | Fail-safe switch. When `false`, all writes return `null` and reads return empty. `.env.example` sets it to `false` |
| `ENABLE_CARDANO` | `true` | Second switch with the same effect: the anchor runs only if neither is `false`. `.env.example` sets it to `false` |
| `USE_MOCK_MIDNIGHT` | `false` | Use offline mock Midnight reader when `true` |
| `MOCK_MIDNIGHT_LEDGER_FILE` | — | Optional JSON ledger snapshot for mock Midnight mode |
| `MIDNIGHT_NETWORK` | `preview` | Midnight network name recorded in checkpoints |
| `MIDNIGHT_INDEXER_URL` | `https://indexer.preview.midnight.network/api/v4/graphql` | Public Midnight GraphQL v4 indexer |
| `MIDNIGHT_CONTRACT_ADDRESS` | `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd` | P1's VerifiedBuyers contract on Midnight Preview |
| `USE_MOCK_CARDANO` | `false` | Use local file-backed mock Cardano store when `true` |
| `MOCK_CARDANO_FILE` | `.anchor-mock-cardano.json` | JSON file for mock Cardano checkpoints (`memory` for in-memory only) |
| `CARDANO_NETWORK` | `preprod` | Must be `preprod` |
| `BLOCKFROST_PROJECT_ID` | — | Optional Blockfrost Preprod key (omit to use Koios Preprod) |
| `CARDANO_ANCHOR_MNEMONIC` | — | **Secret** 24-word mnemonic for signing Cardano Preprod checkpoints (falls back to `CARDANO_OPERATOR_MNEMONIC`). Never commit |
| `CARDANO_ANCHOR_ADDRESS` | derived from mnemonic | Optional Preprod `addr_test1...` address for read-only Koios lookups |
| `ANCHOR_INTERVAL_MS` | `3600000` | Checkpoint interval in milliseconds (default 1 hour) |
| `ANCHOR_PORT` | `4100` | Port for the optional read-only HTTP status/proof API |

## Optional HTTP endpoints (`anchor:start`)

Consumed only by `apps/web/src/optional` (never by `apps/server`):

- `GET /health` → `{ ok, enabled, midnight, cardano }`
- `GET /checkpoints` → `{ items: AnchoredCheckpoint[] }`
- `GET /checkpoints/latest` → `{ latest: AnchoredCheckpoint | null }`
- `GET /proof/:nullifier` → `{ anchored, latest, proof }` (Merkle inclusion proof against the latest checkpoint)

## Privacy checklist (P3)

- Zero buyer personal data (name, phone, address, order ID, review text, review pass secret) is ever read by or written by `apps/anchor`.
- Cardano metadata (label `7374`) stores only network name, contract address, Midnight block height, review count, the 32-byte Merkle root, and UTC timestamp.
- All mnemonics stay in `.env` (git-ignored) and are never logged.

## Commands

The publish, verify and service commands expect the settings from [step 4](#set-up-from-scratch) in `.env`, or on the command line as shown.

```bash
# Build workspace dependencies first (once)
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build

# Run tests, typecheck, and one-way dependency check
pnpm --filter @trusttag/anchor test
pnpm --filter @trusttag/anchor typecheck
pnpm --filter @trusttag/anchor check:one-way

# Generate a fresh Cardano Preprod test wallet (paste values into git-ignored .env)
pnpm --filter @trusttag/anchor anchor:wallet -- --new

# Try it offline: no blockchain, no wallet
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=true USE_MOCK_CARDANO=true \
  pnpm --filter @trusttag/anchor anchor:once

# Publish one checkpoint to Cardano Preprod (needs a funded test wallet)
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=false USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:once

# Verify a checkpoint on Cardano against Midnight (no wallet or API key needed)
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:verify -- --tx <cardanoTxId>

# Run hourly service + read-only HTTP proof API (needs a funded test wallet)
ENABLE_CARDANO=true ENABLE_ANCHOR=true USE_MOCK_MIDNIGHT=false USE_MOCK_CARDANO=false \
  pnpm --filter @trusttag/anchor anchor:start
```

## Done

- [x] Live Midnight Preview indexer reader + contract state decoder
- [x] Offline mock reader with historical block snapshots
- [x] Cardano Preprod anchor store (Koios + Blockfrost via Mesh SDK), mock store, disabled mode
- [x] Hourly checkpoint runner, optional HTTP proof API, and CLI commands
- [x] Standalone `anchor:verify` command verified live on Cardano Preprod + Midnight Preview
- [x] One-way dependency check (`check:one-way`) ready for P4's CI
