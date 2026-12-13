# apps/anchor · `@trusttag/anchor`

**Owner: P3 · Trust and Verification Lead.** Part of the **optional** Cardano anchor.

Reads the public review log from Midnight, computes a Merkle root with `@trusttag/anchor-core`, and checkpoints it to Cardano Preprod. Also provides the standalone verifier.

> **One-way rule.** This app only reads from Midnight. Nothing in the core product imports it; turning off `ENABLE_ANCHOR` or deleting this folder leaves the product untouched.

## Midnight review reader

Until `@trusttag/midnight-client` (P2) ships its review-log reader, `apps/anchor` includes a self-contained `MidnightReviewReader` behind a single interface (`src/midnight/types.ts`). Swapping in P2's reader later is a one-line change in `src/midnight/index.ts`.

- **Real mode** (`USE_MOCK_MIDNIGHT=false`, default): queries Midnight's public GraphQL v4 indexer (`MIDNIGHT_INDEXER_URL`), pins to the exact block height, and decodes the serialized `ContractState` using `@midnight-ntwrk/compact-runtime` and `@trusttag/midnight-contract`. Supports historical reads via `{ blockHeight }`.
- **Mock mode** (`USE_MOCK_MIDNIGHT=true`): in-memory mock with per-height history, or loaded from a JSON file via `MOCK_MIDNIGHT_LEDGER_FILE`.

### Environment variables

| Variable | Default | Meaning |
| --- | --- | --- |
| `USE_MOCK_MIDNIGHT` | `false` | Use the offline mock reader when `true` |
| `MOCK_MIDNIGHT_LEDGER_FILE` | — | Optional JSON ledger snapshot for mock mode |
| `MIDNIGHT_NETWORK` | `preview` | Midnight network name recorded in checkpoints |
| `MIDNIGHT_INDEXER_URL` | `https://indexer.preview.midnight.network/api/v4/graphql` | Public Midnight GraphQL v4 indexer |
| `MIDNIGHT_CONTRACT_ADDRESS` | `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd` | P1's VerifiedBuyers contract on Midnight Preview |

## Commands

```bash
pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/anchor-core build
pnpm --filter @trusttag/anchor test
pnpm --filter @trusttag/anchor typecheck
pnpm --filter @trusttag/anchor build
```

## Status

- [x] Live Midnight Preview indexer reader + contract state decoder
- [x] Offline mock reader with historical block snapshots
- [ ] Anchor service + Cardano Preprod writer (next PR)
- [ ] Standalone `anchor:verify` command and removal check
