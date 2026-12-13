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
| First live checkpoint tx | `a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6` |
| Explorer link | https://preprod.cexplorer.io/tx/a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6 |
| Midnight block anchored | `517772` |

Anyone can verify that live checkpoint with zero API keys and zero wallets:

```bash
pnpm --filter @trusttag/anchor anchor:verify -- --tx a19868e4c00787900ffe422bbc7afe41c3643103586e69c7f4514a5b4b6c6ea6
```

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

## Privacy checklist (P3)

- Zero buyer personal data (name, phone, address, order ID, review text, review pass secret) is ever read by or written by `apps/anchor`.
- Cardano metadata (label `7374`) stores only network name, contract address, Midnight block height, review count, the 32-byte Merkle root, and UTC timestamp.
- All mnemonics stay in `.env` (git-ignored) and are never logged.

## Commands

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

# Publish one checkpoint (add USE_MOCK_CARDANO=true for offline mock)
pnpm --filter @trusttag/anchor anchor:once

# Verify a checkpoint on Cardano against Midnight (no wallet or API key needed)
pnpm --filter @trusttag/anchor anchor:verify -- --tx <cardanoTxId>

# Run hourly service + read-only HTTP proof API
pnpm --filter @trusttag/anchor anchor:start
```

## Done

- [x] Live Midnight Preview indexer reader + contract state decoder
- [x] Offline mock reader with historical block snapshots
- [x] Cardano Preprod anchor store (Koios + Blockfrost via Mesh SDK), mock store, disabled mode
- [x] Hourly checkpoint runner, optional HTTP proof API, and CLI commands
- [x] Standalone `anchor:verify` command verified live on Cardano Preprod + Midnight Preview
- [x] One-way dependency check (`check:one-way`) ready for P4's CI
