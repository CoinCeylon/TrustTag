# contracts/midnight · VerifiedBuyers (Compact)

**Owner: P1 · Midnight Contract Lead.** Review buddy: P5. Code owner reviews: P1 + P2.

The Midnight smart contract that keeps a private list of verified buyers per seller and lets a buyer post **one** review **without revealing who they are**.

## What this contract must do

Specification: `docs/INTERFACES.md` §8 "Midnight". In plain words:

1. Only the TrustTag operator can register a seller and add a "commitment" (a scrambled fingerprint of a buyer's secret review pass) when a parcel is delivered.
2. Anyone holding a valid secret pass can call `submitReview`. The contract checks, using a zero-knowledge proof, that:
   - the fingerprint of their secret is in the list for **that seller**,
   - the secret's one-time stamp (nullifier) hasn't been used before,
   - the rating is 1–5.
3. It then records the nullifier, adds the rating to the seller's public counters and stores `(sellerKey, nullifier, reviewHash, rating)` publicly.
4. The secret and which commitment matched stay private.

It also exports two pure helpers, `computeCommitment(secret, sellerKey)` and `computeNullifier(secret)`, so P2's TypeScript uses **exactly** the same hashes as the contract.

## Folder layout

```
contracts/midnight/
├── README.md
├── src/
│   └── verified-buyers.compact     # the contract
├── managed/                         # compiler output (generated; committed so P2 can use it)
├── test/
│   └── verified-buyers.test.ts      # Vitest tests using the compiled contract simulator
├── scripts/
│   └── deploy.ts                    # deploys to Midnight Preprod, prints the address
└── package.json                     # name: @trusttag/midnight-contract
```

## Commands

```bash
pnpm --filter @trusttag/midnight-contract compile      # compact compile +0.37.0 src/verified-buyers.compact managed
pnpm --filter @trusttag/midnight-contract test
pnpm --filter @trusttag/midnight-contract typecheck    # build @trusttag/shared first: pnpm --filter @trusttag/shared build
pnpm --filter @trusttag/midnight-contract run deploy   # needs MIDNIGHT_OPERATOR_SEED, proof server running
```

- **`run deploy`, not `deploy`:** `pnpm deploy` is a built-in pnpm command, so without `run` your script never runs.
- `compile` needs the `compact` CLI on your `PATH` (`~/.local/bin`). The `+0.37.0` makes everyone compile with the same toolchain, even if a newer one is installed.
- `deploy` runs through `tsx`, because some system Node builds (e.g. Debian's) can't run `.ts` files directly.
- After any change to the contract, run `compile` and commit `managed/` too.

After deploying, put the address in your `.env` as `MIDNIGHT_CONTRACT_ADDRESS` and `NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS`, and post it in `#interfaces` for everyone.

## Versions (P1 pins these for the whole team)

Use the versions in the official Midnight support matrix. At the time of writing (ledger 9): Compact toolchain **0.36.1**, proof server **9.0.2**, Midnight.js **5.0.1**. Write the final pins in `docs/DECISIONS.md` and the root `package.json` in Phase 0.

## Tasks (one AI session each, in order)

| # | Phase | Task | Done when |
| --- | --- | --- | --- |
| 1 | 0 | Install toolchain; compile and deploy Midnight's hello-world / counter example to Preprod | Tx ID posted in chat |
| 2 | 0 | Pin versions; write `package.json` scripts above | `pnpm … compile` works |
| 3 | 1 | Ledger state + `registerSeller` + operator check, with tests | Non-operator call fails in test |
| 4 | 1 | `addCommitment` + per-seller `deliveryCount`, with tests | |
| 5 | 1 | `computeCommitment`, `computeNullifier` pure circuits | P2 can import them from `managed/` |
| 6 | 1 | `submitReview` with Merkle membership + nullifier, with tests (valid, wrong seller, reused pass, rating 0 or 6) | All four cases tested |
| 7 | 2 | `deploy.ts`; deploy to Preprod; hand off to P2 | P2 registers a seller on Preprod |
| 8 | 3 | Edge-case tests, gas/size check, code comments for judges | |
| 9 | 4 | One pitch slide: "How we keep reviewers anonymous" | |

Tip for your AI: Midnight's example "private voting" / "bulletin board" contracts use the same patterns (Merkle tree membership, nullifiers, owner checks). Study them before task 6.

## Rules

- Do not change circuit names or argument order without an interface change (§6 in `TEAM_WORKFLOW.md`).
- Recompile and commit `managed/` whenever the contract changes, and tell P2.
- Never commit the operator seed.
