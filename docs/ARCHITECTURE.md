# TrustTag architecture

> **v1.1 status (2026-12-13):** `cardano-client` and the Cardano contracts below are not built for the demo; the server runs with `ENABLE_CARDANO=false`. Cardano's role is now the optional, read-only anchor in `apps/anchor` (see `INTERFACES.md` §12). Midnight runs on **Preview**.

**Midnight is the core (it proves a reviewer really bought, without revealing who). Cardano is the public, permanent layer on top (delivery receipts, review archive, seller badge).** If Cardano fails, `ENABLE_CARDANO=false` and the product still works end to end.

## The parts

```
apps/web (P5)  ──REST──▶  apps/server (P4)
     │                        │
     │                        ├──▶ midnight-client (P2) ──▶ Midnight: VerifiedBuyers (P1)
     │                        │
     │                        └──▶ cardano-client (P3)  ──▶ Cardano Preprod:
     │                                                       review_vault, trust_badge,
     │                                                       delivery receipts (P3)
     │
     └──submitReview()──▶ midnight-client/browser (P2) ──▶ proof server :6300 ──▶ Midnight
```

`packages/shared` (P5) is imported by everyone: types, schemas, hash helpers, constants.

### The demo shop and courier (demo only)

The connected seller's website and the courier's delivery tracking stand in for other companies' systems, so each is its own site with its own server. They reach TrustTag only through the public webhooks and the widget:

```
apps/demo-shop :3001 ──POST /integrations/orders──────────▶ apps/server :4000
     │
     └──books the parcel (no phone or address)──▶ apps/demo-courier :3002
                                                       │
apps/server :4000 ◀──POST /integrations/delivery-events┘
```

The shop page also loads `widget.js` from `apps/web` (port 3000). Manual sellers don't use these sites: their rider uses TrustTag's own `/rider` page.

## The full flow, step by step

| #   | What happens                                                                                                                   | Who's code                             | Chain                                  |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------- | -------------------------------------- |
| 1   | Seller signs up on the dashboard                                                                                               | web → server                           | Midnight: `registerSeller`             |
| 2   | Seller creates an order (item, price, buyer phone, address)                                                                    | web → server                           | none (database only)                   |
| 3   | Rider marks the parcel delivered on the rider page                                                                             | web → server                           |                                        |
| 3a  | Server creates a secret review pass and its commitment                                                                         | server + midnight-client               |                                        |
| 3b  | Commitment is added to the seller's set                                                                                        | midnight-client                        | Midnight: `addCommitment`              |
| 3c  | Courier-signed delivery receipt is written                                                                                     | cardano-client                         | Cardano: metadata tx                   |
| 3d  | Buyer gets an SMS with the review link; server forgets the secret                                                              | server                                 |                                        |
| 4   | Buyer opens the link; review page reads the secret from the `#` part of the URL                                                | web                                    |                                        |
| 5   | Buyer writes stars + text; the page calls `submitReview`, which sends the pass once to the server's proof route (Decision 004) | web + midnight-client/browser → server | Midnight: `submitReview` (ZK proof)    |
| 6   | Page sends the review text + nullifier + Midnight tx ID to the server                                                          | web → server                           |                                        |
| 7   | Server checks the review is on the Midnight ledger, saves the text                                                             | server + midnight-client               | Midnight: read                         |
| 8   | Server archives the review and updates the badge                                                                               | cardano-client                         | Cardano: `review_vault`, `trust_badge` |
| 9   | Trust page, widget, badge SVG and link preview show the new numbers                                                            | web ← server                           | reads both                             |

## What data lives where

| Data                                        | Where                                                           | Public?                          |
| ------------------------------------------- | --------------------------------------------------------------- | -------------------------------- |
| Seller name, slug                           | Server DB + Cardano badge                                       | Yes                              |
| Buyer phone, address                        | Server DB only                                                  | No (seller dashboard only)       |
| Review pass secret                          | SMS link only. Never in DB, never in logs                       | No                               |
| Commitment, nullifier, rating, reviewHash   | Midnight public ledger                                          | Yes, but not linkable to a buyer |
| Which buyer wrote which review              | Nowhere                                                         | —                                |
| Review text                                 | Server DB (its hash is on both chains, so edits are detectable) | Yes                              |
| Delivery receipt (orderHash, courier, time) | Cardano metadata                                                | Yes, no personal data            |
| Review archive copy                         | Cardano `review_vault` (unspendable)                            | Yes                              |
| Badge (rating, counts)                      | Cardano CIP-68 datum                                            | Yes                              |

## Privacy rules (everyone, every AI)

1. The review pass secret is created in step 3a and must disappear after the SMS is sent. Do not save it in the database, a log or an error message.
2. Buyer phone and address never leave the server except to that seller's dashboard routes. Never send them to a chain.
3. Nothing that could link a review to an order is stored: no orderId on reviews, no timestamps that pair them up (review `createdAt` is when the review was posted, not the delivery time).
4. Mock SMS (`MOCK_SMS=true`) keeps messages in memory only, for the demo.

**Known hackathon simplifications** (say these honestly if judges ask): the server sees the secret briefly when creating it, and again when the buyer submits (it makes the proof for them, Decision 004); proofs use a proof server we run; seller login is simplified. Production fixes are in `docs/DECISIONS.md`.

## Fail-safe modes

| `USE_MOCK_MIDNIGHT` | `USE_MOCK_CARDANO` | `ENABLE_CARDANO` | Use for                                                            |
| ------------------- | ------------------ | ---------------- | ------------------------------------------------------------------ |
| true                | true               | true             | Building UI and server before chains are ready                     |
| false               | true               | true             | Midnight real, Cardano still being built                           |
| false               | false              | true             | **Full hybrid demo (target)**                                      |
| false               | —                  | false            | **Fallback demo:** Midnight only, if Cardano isn't ready at Sync 4 |

The web shows "Cardano archive" links only when `TrustSummary.sources.cardano` is `live`.

## Blockchain words used in this repo

| Word                                 | Meaning here                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| Wallet / seed / mnemonic             | The secret that lets a program sign transactions. Ours are test wallets, kept in `.env` |
| Transaction (tx), tx ID              | One write to a chain, and its receipt number                                            |
| Preprod                              | Practice network with free test tokens                                                  |
| Smart contract / validator / circuit | Code on the chain that decides whether a write is allowed                               |
| UTxO, datum                          | Cardano stores data as "envelopes" (UTxOs) with data attached (datum)                   |
| Metadata                             | A note attached to a Cardano transaction                                                |
| CIP-68                               | Cardano standard for tokens whose data can be updated                                   |
| ZK proof                             | Proof that a statement is true without revealing the data behind it                     |
| Commitment / nullifier               | Fingerprint of the secret pass / one-time stamp that stops double reviews               |
| Proof server                         | Docker program (port 6300) that builds Midnight proofs                                  |
| Indexer                              | Service we query to read Midnight's ledger                                              |
| DUST                                 | Resource that pays Midnight transaction fees                                            |
