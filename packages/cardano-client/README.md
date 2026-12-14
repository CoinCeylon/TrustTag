# packages/cardano-client · `@trusttag/cardano-client`

> **Not built in v1.1.** This is a design only; there is no code here. The working Cardano part is [`apps/anchor`](../../apps/anchor/README.md).

**Owner: P3 · Cardano Lead.** Review buddy: P2. Code owner reviews: P3 + P4.

The only way the app talks to Cardano. Uses Mesh SDK + Blockfrost on Preprod, and P3's Aiken contracts from `contracts/cardano/plutus.json`. Server side only.

## Public interface

Exactly as in `docs/INTERFACES.md` §5: `createCardanoClient(env)` returning `CardanoClient`.

| Env | Mode returned |
| --- | --- |
| `ENABLE_CARDANO=false` | `disabled`: writes return `null`, reads return empty lists |
| `USE_MOCK_CARDANO=true` | `mock`: in memory, `ChainRef.mock = true`, `txId: "mock-ca-<n>"` |
| otherwise | `real` |

## Folder layout

```
packages/cardano-client/
├── README.md
├── package.json              # name @trusttag/cardano-client
├── src/
│   ├── index.ts              # createCardanoClient, types
│   ├── real/
│   │   ├── wallets.ts        # operator + courier wallets from mnemonics (MeshWallet)
│   │   ├── delivery.ts       # recordDelivery: metadata tx label 7373, signed by courier
│   │   ├── archive.ts        # archiveReview: lock output at review_vault with inline datum
│   │   ├── badge.ts          # upsertBadge: CIP-68 mint / update reference datum
│   │   └── read.ts           # getSellerOnChain via Blockfrost
│   ├── mock/mock-client.ts
│   └── disabled.ts
└── test/
    ├── mock.test.ts
    └── datum-encoding.test.ts   # datums encode exactly like INTERFACES §8
```

## Tasks (one AI session each, in order, after `contracts/cardano` task 1)

| # | Phase | Task | Done when |
| --- | --- | --- | --- |
| 1 | 1 | Mock + disabled clients, with tests | P4 runs the server on them |
| 2 | 2 | Wallets + `recordDelivery` (courier-signed metadata) | Receipt visible on preprod.cexplorer.io |
| 3 | 3 | `archiveReview` | Output at the vault address with the datum |
| 4 | 3 | `upsertBadge` (first mint, then datum update) | Badge visible in Lace / explorer |
| 5 | 3 | `getSellerOnChain` (only count receipts from `CARDANO_COURIER_ADDRESSES`) | Numbers match the trust page |
| 6 | 3 | `explorerTxUrl`; retries + friendly `CHAIN_UNAVAILABLE` errors | |
| 7 | 4 | Demo steps 3 and 7; "why Cardano" pitch slide | |

## Rules

- Never put personal data (phone, address, review text) on Cardano: only hashes, ratings, counts and IDs from INTERFACES §8.
- Function names and return shapes are fixed by `INTERFACES.md`.
- Keep test ADA topped up in the operator and courier wallets before every sync.
