# contracts/cardano · Aiken contracts

> **Not built in v1.1.** This is a design only; there is no code here. The working Cardano part is [`apps/anchor`](../../apps/anchor/README.md).

**Owner: P3 · Cardano Lead.** Review buddy: P2. Code owner reviews: P3 + P4.

Two small Aiken contracts that make TrustTag's public record on Cardano Preprod permanent and checkable.

## What each contract does

Specification: `docs/INTERFACES.md` §8 "Cardano".

| Contract | Type | Plain-English rule |
| --- | --- | --- |
| `review_vault` | Spending validator | Holds archived reviews. **Spending always fails**, so nobody (not the seller, not us) can ever remove a review. Datum: `ReviewDatum { seller_key, review_hash, rating, midnight_tx, created_at }` |
| `trust_badge` | Minting policy (CIP-68) | Mints a seller's badge token pair. Only allowed when the TrustTag operator signs. The reference token (label 100) carries `BadgeDatum { seller_key, rating_x100, review_count, delivery_count, updated_at }` |

Delivery receipts are **not** a contract: they are courier-signed metadata transactions (Decision 003), built in `packages/cardano-client`.

## Folder layout

```
contracts/cardano/
├── README.md
├── aiken.toml
├── validators/
│   ├── review_vault.ak
│   └── trust_badge.ak
├── lib/trusttag/
│   └── types.ak          # ReviewDatum, BadgeDatum
├── plutus.json           # build output (committed; cardano-client reads it)
└── package.json          # name @trusttag/cardano-contracts; scripts call aiken
```

## Commands

```bash
pnpm --filter @trusttag/cardano-contracts build   # aiken build → plutus.json
pnpm --filter @trusttag/cardano-contracts test    # aiken check
```

## Tasks (one AI session each, in order)

| # | Phase | Task | Done when |
| --- | --- | --- | --- |
| 1 | 0 | Install Aiken; build the Aiken "hello world"; make test wallets; get test ADA; Blockfrost key | Hello-world tx on preprod.cexplorer.io |
| 2 | 1 | `types.ak` with both datums matching INTERFACES §8 | Builds |
| 3 | 1 | `review_vault` (always fails on spend) + tests | `aiken check` passes |
| 4 | 1 | `trust_badge` policy (operator signature required) + tests | `aiken check` passes |
| 5 | 2 | Build `plutus.json`; note script address and policy ID in `docs/DECISIONS.md` | cardano-client can load them |
| 6 | 4 | Comments in plain English at the top of each validator, for judges | |

Then continue with `packages/cardano-client` tasks.

## Rules

- Datum field names and order are part of the interface; change only through the interface-change process.
- Rebuild and commit `plutus.json` whenever a validator changes.
- Preprod only. Never commit mnemonics or the Blockfrost key.
