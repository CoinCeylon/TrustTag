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
├── managed/                         # compiler output (committed, except keys/: run `compile` to get them)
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
- After any change to the contract, run `compile` and commit `managed/` too. `managed/keys/` (proving keys, ~11 MB per circuit) is gitignored, so anyone who needs the keys (P2, the deploy script) runs `compile` once after pulling.

### Deploying (task 7)

`run deploy` reads the root `.env` and needs:

| Variable | Preprod value |
| --- | --- |
| `MIDNIGHT_NETWORK` | `preprod` (the default) |
| `MIDNIGHT_OPERATOR_SEED` | 64 hex chars; this wallet pays the fees, so fund it at the faucet first |
| `MIDNIGHT_NODE_URL` | `https://rpc.midnight-preprod.blockfrost.io?project_id=<id>` (the WebSocket URL is derived from it) |
| `MIDNIGHT_INDEXER_URL` | `https://midnight-preprod.blockfrost.io/api/v0?project_id=<id>` |
| `MIDNIGHT_INDEXER_WS_URL` | `wss://midnight-preprod.blockfrost.io/api/v0/ws?project_id=<id>` |
| `PROOF_SERVER_URL` | `http://localhost:6300` (the default) |

The Blockfrost project ID goes **inside the URLs**, so no new env var is needed.

It syncs the operator wallet, registers its tNIGHT for DUST if needed (the first Preprod sync can take hours), deploys, prints the contract address and tx ID, and **writes `MIDNIGHT_CONTRACT_ADDRESS` and `NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS` into the root `.env`**. Post the address in `#interfaces`.

**Operator key rule (P2 must match this):** the contract's operator secret key is the **32 bytes of `MIDNIGHT_OPERATOR_SEED`**. The deploy stores only its hash, so `registerSeller` and `addCommitment` only work from a client whose `operatorSecretKey` witness returns those same bytes.

Tested on 2026-12-12 against a local Midnight devnet: deploy succeeded, then `registerSeller` as the operator went through with a real proof and the seller showed up in the on-chain ledger.

## Deployments

| Network | Contract address | Deploy tx | Date |
| --- | --- | --- | --- |
| **Midnight Preview** | `d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd` | `00c349373546afc7ead4803246ba6acb34ee4dedb629af74ee23304f7af3c13d8e` | 2026-12-12 |
| Midnight Preprod | not deployed: paused 2026-12-13, Blockfrost throttles the wallet SDK (see #11) | | |

The Preview deployment is confirmed by the public indexer (`contractAction` → `ContractDeploy`). To use it, set these in your `.env` (Preview needs no token):

```
MIDNIGHT_NETWORK=preview
NEXT_PUBLIC_MIDNIGHT_NETWORK=preview
MIDNIGHT_NODE_URL=https://rpc.preview.midnight.network
MIDNIGHT_INDEXER_URL=https://indexer.preview.midnight.network/api/v4/graphql
MIDNIGHT_INDEXER_WS_URL=wss://indexer.preview.midnight.network/api/v4/graphql/ws
MIDNIGHT_CONTRACT_ADDRESS=d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd
NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd
```

Copy each `MIDNIGHT_*` URL into its `NEXT_PUBLIC_` twin as well. `MIDNIGHT_OPERATOR_SEED` for this deployment is shared privately by P1 (the operator key is its 32 bytes; see "Deploying").

## For P2: using the compiled contract

Add `"@trusttag/midnight-contract": "workspace:*"` to `packages/midnight-client` and import it through the package (never through file paths):

```ts
import { Contract, ledger, pureCircuits } from "@trusttag/midnight-contract";

// The ONLY way to compute these (docs/INTERFACES.md §1). Inputs and outputs are 32-byte Uint8Arrays.
const commitment = pureCircuits.computeCommitment(secret, sellerKey);
const nullifier = pureCircuits.computeNullifier(secret);
```

The zk config (keys + zkir) lives at `@trusttag/midnight-contract/managed/…`. Run `compile` first so `managed/keys/` exists.

**Test vectors** (pinned in `test/verified-buyers.test.ts`; your code must produce the same):

| Call | Result (hex) |
| --- | --- |
| `computeCommitment(0x01×32, sellerKeyFromSlug("nimmis-batiks"))` | `a815a22b010c14a813ecd1b8f5a120102a6b23a9be6d66cbafd08bce1b1ed141` |
| `computeNullifier(0x01×32)` | `743091d4aa9b11089fa8bb44899d4a63cbdc3a4fcf76ff209ce8942bfb3fbb80` |

What's inside: `computeCommitment = persistentHash([pad(32, "trusttag:commitment"), secret, sellerKey])`, `computeNullifier = persistentHash([pad(32, "trusttag:nullifier"), secret])`. Don't re-implement them; call `pureCircuits`.

### Witnesses P2's client must supply

`new Contract(witnesses)` needs all three. A working reference is `witnesses` in `test/simulator.ts`.

| Witness | Returns | Used by |
| --- | --- | --- |
| `operatorSecretKey()` | 32-byte operator key (from `MIDNIGHT_OPERATOR_SEED`-derived private state) | `registerSeller`, `addCommitment` |
| `reviewSecret()` | the buyer's 32-byte review pass secret | `submitReview` |
| `commitmentPath(commitment)` | `ledger.commitments.findPathForLeaf(commitment)`; if not found, `pathForLeaf(0n, commitment)` so the contract rejects it | `submitReview` |

### Circuit errors, mapped to `SubmitReviewResult` (INTERFACES §4b)

| Contract error message | Return |
| --- | --- |
| `Invalid review pass` | `{ status: 'invalid_pass' }` |
| `Review pass already used` | `{ status: 'already_used' }` |
| `Rating must be between 1 and 5`, `Seller is not registered` | `{ status: 'error', message }` |
| `Only the operator can do this` | thrown by `registerSeller` / `addCommitment` when the key is wrong |

`submitReview(sellerKey, rating, reviewHash)` takes `rating` as a `bigint` (`BigInt(rating)`). After a review, the public record is `ledger.reviews.lookup(nullifier)` = `{ sellerKey, reviewHash, rating }`, which is what `isReviewRecorded` should check.

## Size and speed (measured 2026-12-12)

| Circuit | ZK instructions | Proving key | Full tx, local devnet |
| --- | --- | --- | --- |
| deploy | — | — | 17.5 s |
| `registerSeller` | 44 | 11 MB | 24 s |
| `addCommitment` | 48 | 11 MB | 24 s |
| `submitReview` | 164 | 22 MB | 24 s |
| `computeCommitment`, `computeNullifier` | pure (no proof) | — | instant |

- Measured with real proofs from proof server 9.0.2, on a local devnet (22-core machine). Every call took 24 s, so block confirmation is most of the wait, not proving. Expect Preprod to be slower.
- **A reused pass is rejected in 0.1 s**, before any proof is made: the contract's checks run locally first. Good for the "try to review twice" moment in the demo.
- The commitments tree has depth 16 (65,536 deliveries). Deeper trees make `submitReview` bigger.

## Known limits (say these honestly if judges ask)

- **One secret = one review, across all sellers.** The nullifier doesn't include the seller. That's fine because the server makes a fresh secret for every delivery.
- **A duplicate commitment counts as two deliveries** but still allows only one review. The operator (our server) must not record the same delivery twice.
- **The operator is trusted** to add commitments only for real deliveries. The courier-signed Cardano receipt (P3) is the public check on that.

## Versions (P1 pins these for the whole team)

Use the versions in the official Midnight support matrix. At the time of writing (ledger 9): Compact toolchain **0.36.1**, proof server **9.0.2**, Midnight.js **5.0.1**. Write the final pins in `docs/DECISIONS.md` and the root `package.json` in Phase 0.

**Proposed pins (P1, checked 2026-12-12 against the [support matrix](https://docs.midnight.network/relnotes/support-matrix)).** The numbers above are out of date. Waiting for team approval, because `CLAUDE.md` §4 still lists the old ones:

| Component | Version |
| --- | --- |
| `compact` CLI (devtools) | 0.5.3 |
| Compact toolchain (`compact compile`) | **0.37.0** (language 0.29) |
| Proof server image | `midnightntwrk/proof-server:9.0.2` |
| Midnight.js (`@midnightntwrk/midnight-js-*`) | **6.0.0** |
| Wallet SDK (`@midnightntwrk/wallet-sdk`) | 2.0.1 |
| Indexer | 4.4.101 |

Install: `curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/latest/download/compact-installer.sh | sh`, then `compact update 0.37.0`. Check with `compact compile --version`.

## Network status (checked 2026-12-12; read before connecting to Preprod)

- **Midnight Preprod is only reachable through Blockfrost.** Midnight shut down its own Preprod indexer (9 Oct 2026) and node RPC (18 Nov 2026). Every request needs a Blockfrost **Midnight Preprod** project ID (it starts with `nightpreprod`); this is a different project from the Cardano one.
  - Node: `https://rpc.midnight-preprod.blockfrost.io?project_id=<id>` (WebSocket: `wss://…` with the same query)
  - Indexer: `https://midnight-preprod.blockfrost.io/api/v0?project_id=<id>` (WebSocket: `wss://midnight-preprod.blockfrost.io/api/v0/ws?project_id=<id>`)
  - There is no env var for this ID in `docs/INTERFACES.md` §9 yet. **Interface change request pending** (P1 → P5).
- **Blockfrost is shutting down.** Its dashboard says Cardano keys stop working on Preview **15 Dec 2026**, Preprod **30 Dec 2026** and Mainnet 31 Jan 2027. The notice does not mention Midnight. Our demo is on **17 Dec**, so Cardano Preprod still works for it, but **don't use Cardano Preview**. Recommended Cardano replacement: Demeter (demeter.run), which Mesh supports through `BlockfrostProvider`. That's for P3 to decide.
- **Fallback if Blockfrost's Midnight service disappears:** Midnight **Preview**, which Midnight still hosts itself and which needs no token (`https://rpc.preview.midnight.network`, `https://indexer.preview.midnight.network/api/v4/graphql`, faucet `https://faucet.preview.midnight.network/`). Switching would be a team decision.
- Preprod faucet: https://midnight-tmnight-preprod.nethermind.dev/ (paste the unshielded `mn_addr_preprod1…` address). Explorer: https://preprod.midnightexplorer.com/.
- **Known issue:** the Midnight.js wallet opens several node WebSockets at once. On 2026-12-12 Blockfrost closed them with code 1006 during start-up, while single requests worked fine. Under investigation.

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
- Recompile and commit `managed/` (minus the ignored `keys/`) whenever the contract changes, and tell P2.
- Never commit the operator seed.
