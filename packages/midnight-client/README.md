# packages/midnight-client · `@trusttag/midnight-client`

**Owner: P2 · Privacy Flow Lead.** Review buddy: P1. Code owner reviews: P2 + P1.

The only way the rest of the app talks to Midnight. Wraps P1's compiled contract with Midnight.js and gives everyone simple TypeScript functions, plus a mock that behaves the same.

## Public interface

Exactly as in `docs/INTERFACES.md` §4. Two entry points:

| Import | Runs in | Used by |
| --- | --- | --- |
| `@trusttag/midnight-client` → `createMidnightClient(env)` | Node (server) | P4 |
| `@trusttag/midnight-client/browser` → `submitReview(input, onStage?)` | Browser | P5's review page |

`createMidnightClient` returns the **mock** when `USE_MOCK_MIDNIGHT=true`, otherwise the real client. The browser `submitReview` reads `NEXT_PUBLIC_USE_MOCK_MIDNIGHT` (and `NEXT_PUBLIC_API_URL` for the mock route) instead, because browsers can't see server env vars.

## Folder layout

```
packages/midnight-client/
├── README.md
├── package.json              # name @trusttag/midnight-client; exports "." and "./browser"
├── src/
│   ├── index.ts              # createMidnightClient, re-exports types
│   ├── browser.ts            # submitReview
│   ├── real/
│   │   ├── providers.ts      # Midnight.js providers: indexer, proof server, wallet
│   │   ├── server-client.ts  # real MidnightClient
│   │   └── browser-submit.ts # real submitReview
│   ├── mock/
│   │   ├── mock-client.ts    # in-memory MidnightClient
│   │   └── mock-submit.ts    # in-memory submitReview
│   └── hashes.ts             # computeCommitment / computeNullifier from the compiled contract
├── test/
│   ├── mock.test.ts          # mock behaves per INTERFACES §4
│   └── contract-parity.test.ts  # real hashes == mock hashes for fixed inputs
└── docker-compose.proof-server.yml   # used by root `pnpm proof-server`
```

## How the mock must behave (so swapping to real changes nothing)

- Keeps sellers, commitments, nullifiers and reviews in memory **on the server**. The browser mock `submitReview` calls `POST /api/midnight/submit-review`, which runs `submitReviewServerSide` on the server mock, so there is one shared mock ledger.
- Uses the **same** `computeCommitment` / `computeNullifier` as real (from `hashes.ts`), so commitments match across modes.
- Returns `ChainRef` with `mock: true`, `txId: "mock-mn-<n>"`, `explorerUrl: null`.
- `submitReview` returns `already_used` and `invalid_pass` in the same cases as the contract.
- Waits ~1.5 s in the `proving` stage so the UI shows the progress step.

## Commands

```bash
pnpm proof-server                                   # from repo root: Docker proof server on :6300
pnpm --filter @trusttag/midnight-client test
pnpm --filter @trusttag/midnight-client build
```

## Tasks (one AI session each, in order)

| # | Phase | Task | Done when |
| --- | --- | --- | --- |
| 1 | 0 | `docker-compose.proof-server.yml` + root `pnpm proof-server`; write setup steps in this README | Everyone's proof server answers on :6300 |
| 2 | 0 | **Spike:** can the browser prove and the operator wallet pay? Write Decision 004 | Entry in `docs/DECISIONS.md` |
| 3 | 1 | Mock server client + mock `submitReview`, with tests | P4 and P5 use them |
| 4 | 2 | Providers (indexer, proof server, operator wallet) | Connects to Preprod |
| 5 | 2 | Real `registerSeller`, `addCommitment`, `getSellerState`, `isReviewRecorded` | `/api/health` shows `midnight: "real"` |
| 6 | 2 | Real `submitReview` per Decision 004 + `onStage` callbacks | A real review is accepted; reuse rejected |
| 7 | 2 | `contract-parity.test.ts` | Passes |
| 8 | 3 | Retries, timeouts, friendly errors; measure proof time | Proof time posted in chat |
| 9 | 4 | Demo step 5 (double review rejected) polished | |

## Rules

- Never log the secret. Never send it anywhere except the proof path chosen in Decision 004.
- Function names and return shapes are fixed by `INTERFACES.md`.
- If P1 changes the contract, re-run the parity test before merging.
