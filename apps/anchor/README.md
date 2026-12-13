# apps/anchor · `@trusttag/anchor`

**Owner: P3 · Trust and Verification Lead.** Part of the **optional** Cardano anchor.

Reads the public review log from Midnight, computes a Merkle root with `@trusttag/anchor-core`, and checkpoints it to Cardano Preprod as transaction metadata (label `7374`). Also exposes an optional read-only HTTP API for inclusion proofs and provides the standalone verifier.

> **One-way rule.** This app only reads from Midnight. Nothing in the core product imports it; setting `ENABLE_ANCHOR=false` or deleting this folder leaves the product untouched.

## Cardano provider note (Koios + Blockfrost)

Blockfrost closed new sign-ups ahead of its December 2026 shutdown. `apps/anchor` therefore supports both providers automatically:
- If `BLOCKFROST_PROJECT_ID` is set, it uses **Blockfrost** (`BlockfrostProvider`).
- Otherwise, it uses **Koios Preprod** (`KoiosProvider('preprod')`), which requires no account or API key.

Test networks only: `networkId` is hard-coded to `0` (Cardano Preprod) and any non-`preprod` `CARDANO_NETWORK` value is rejected.

## Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `ENABLE_ANCHOR` | `true` | Fail-safe switch. When `false`, all writes return `null` and reads return empty |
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

## Commands

```bash
# Build workspace dependencies first (once)
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build

# Run tests and typecheck
pnpm --filter @trusttag/anchor test
pnpm --filter @trusttag/anchor typecheck

# Generate a fresh Cardano Preprod test wallet (paste values into git-ignored .env)
pnpm --filter @trusttag/anchor anchor:wallet -- --new

# Run a single checkpoint on mocks (no blockchain needed)
USE_MOCK_MIDNIGHT=true USE_MOCK_CARDANO=true pnpm --filter @trusttag/anchor anchor:once

# Run a single checkpoint from real Midnight Preview -> mock Cardano
USE_MOCK_CARDANO=true pnpm --filter @trusttag/anchor anchor:once

# Run hourly service + read-only HTTP proof API
pnpm --filter @trusttag/anchor anchor:start
```

## Status

- [x] Live Midnight Preview indexer reader + contract state decoder
- [x] Offline mock reader with historical block snapshots
- [x] Cardano Preprod anchor store (Koios + Blockfrost via Mesh SDK), mock store, disabled mode
- [x] Hourly checkpoint runner, optional HTTP proof API, and CLI commands
- [ ] Standalone `anchor:verify` command and removal check (next PR)
