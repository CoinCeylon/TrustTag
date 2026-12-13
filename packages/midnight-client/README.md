# packages/midnight-client · `@trusttag/midnight-client`

**Owner: P2 · Privacy Flow Lead.** Review buddy: P1. Code owner reviews: P2 + P1.

The only way the rest of the app talks to Midnight. Wraps P1's compiled contract with Midnight.js and gives everyone simple TypeScript functions, plus a mock that behaves the same.

## Public interface

Exactly as in `docs/INTERFACES.md` §4. Three entry points:

| Import                                                                                 | Runs in | Needs a secret?          | Used by                              |
| -------------------------------------------------------------------------------------- | ------- | ------------------------ | ------------------------------------ |
| `@trusttag/midnight-client` → `createMidnightReader(env)`                              | Node    | No                       | P4 (server), P3 (optional anchor)    |
| `@trusttag/midnight-client` → `createMidnightClient(env)`                              | Node    | `MIDNIGHT_OPERATOR_SEED` | P4 (server) only                     |
| `@trusttag/midnight-client/browser` → `submitReview`, `readSellerState`, `readReviews` | Browser | No                       | P5 (review page), P3 (Verify button) |

Mode: server-side factories read `USE_MOCK_MIDNIGHT`; the browser entry reads `NEXT_PUBLIC_USE_MOCK_MIDNIGHT` (browsers can't see server env vars) and `NEXT_PUBLIC_API_URL` for the mock routes.

**Decision 004 = option C** (`docs/DECISIONS.md`): in both mock and real mode, browser `submitReview` sends the pass to `POST /api/midnight/submit-review`. The server proves the review and pays the fee with the operator wallet, then forgets the secret. The browser never needs a wallet or a proof server.

## Folder layout

```
packages/midnight-client/
├── README.md
├── package.json              # name @trusttag/midnight-client; exports "." and "./browser"
├── src/
│   ├── index.ts              # createMidnightReader, createMidnightClient, re-exports types
│   ├── browser.ts            # submitReview, readSellerState, readReviews
│   ├── real/
│   │   ├── providers.ts      # Midnight.js providers: indexer, proof server, wallet
│   │   ├── reader.ts         # real MidnightReader (indexer queries, reviewLog paging)
│   │   ├── operator-client.ts# real MidnightClient (extends reader)
│   │   └── browser-impl.ts   # real browser submit + reads
│   ├── mock/
│   │   ├── mock-ledger.ts    # in-memory ledger (lives in the server process)
│   │   ├── mock-client.ts    # MidnightClient on the mock ledger
│   │   ├── mock-reader.ts    # MidnightReader over HTTP: GET /api/dev/midnight-ledger
│   │   └── mock-browser.ts   # browser functions over the server's mock routes
│   └── hashes.ts             # computeCommitment / computeNullifier from the compiled contract
├── test/
│   ├── mock.test.ts          # mock behaves per INTERFACES §4
│   └── contract-parity.test.ts  # real hashes == mock hashes for fixed inputs
└── docker-compose.proof-server.yml   # used by root `pnpm proof-server`
```

## How the mock must behave (so swapping to real changes nothing)

- **One mock ledger, inside the server process.** `createMidnightClient` in mock mode owns it. Everything else reaches it over HTTP: the mock reader and browser reads use `GET /api/dev/midnight-ledger`; browser `submitReview` uses `POST /api/midnight/submit-review`.
- Same `computeCommitment` / `computeNullifier` as real (from `hashes.ts`).
- `reviewLog` indices start at 0 and only grow, like the real contract.
- `ChainRef`: `mock: true`, `txId: "mock-mn-<n>"`, `explorerUrl: null`.
- `submitReview` returns `already_used` / `invalid_pass` in the same cases as the contract, and waits ~1.5 s in the `proving` stage so the UI shows progress.

## Commands

```bash
pnpm proof-server                                   # from repo root: Docker proof server on :6300
pnpm --filter @trusttag/midnight-client test
pnpm --filter @trusttag/midnight-client build
```

## Proof server setup

The proof server is a Docker program that turns "I know a secret that fits this contract" into a zero-knowledge proof. Every Midnight write (`registerSeller`, `addCommitment`, `submitReview`) needs one. We run version **9.0.2** (pinned by P1; see `contracts/midnight/README.md` → Versions). Never use `latest`.

### 1. Install Docker (once)

**Windows (WSL2):**

1. Install Docker Desktop. Turn on _Settings → Resources → WSL integration → Ubuntu_.
2. Give WSL at least 4 GB of memory (6 GB recommended). Create `C:\Users\<you>\.wslconfig`:
   ```ini
   [wsl2]
   memory=6GB
   ```
   Then run `wsl --shutdown` in PowerShell and reopen Ubuntu.
3. In Ubuntu, `docker version` must show a _Server_ section.

**macOS:** Rancher Desktop (or Docker Desktop). Give its VM at least 4 GB: Rancher Desktop → _Preferences → Virtual Machine → Memory_. `docker version` must show a _Server_ section.

### 2. Start, check, stop

```bash
pnpm proof-server                       # from the repo root; stays in the foreground, Ctrl+C stops it
docker compose -f packages/midnight-client/docker-compose.proof-server.yml up -d   # or: run in the background

curl http://localhost:6300/version      # → 9.0.2
curl http://localhost:6300/health       # → {"status":"ok",...}
curl http://localhost:6300/ready        # → {"status":"ok","jobsProcessing":0,...}; "busy" (503) = queue full

docker compose -f packages/midnight-client/docker-compose.proof-server.yml down    # stop the background one
docker logs -f trusttag-proof-server    # see why a proof was rejected (verbose logs are on)
```

It listens on `127.0.0.1:6300` only, because the proof server has no login and no TLS. Downloaded proving parameters are cached in the `proof-server-params` Docker volume, so restarts are fast.

### Troubleshooting

| Problem                               | Fix                                                                             |
| ------------------------------------- | ------------------------------------------------------------------------------- |
| `Cannot connect to the Docker daemon` | Start Docker Desktop / Rancher Desktop and wait until it says it is running     |
| `port is already allocated` on 6300   | Another proof server is running: `docker ps`, then `docker stop <name>`         |
| Container exits or proofs crash       | Not enough memory: raise WSL / VM memory to 6 GB (see above)                    |
| `/version` is not `9.0.2`             | An old image is running: `docker rm -f trusttag-proof-server`, then start again |

## Tasks (one AI session each, in order)

| #   | Phase | Task                                                                                                                          | Done when                                 |
| --- | ----- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 1   | 0     | `docker-compose.proof-server.yml` (version pinned by P1) + root `pnpm proof-server`; setup steps in this README               | Everyone's proof server answers on :6300  |
| 2   | 0     | **Spike:** can the browser prove while the operator wallet pays? Write Decision 004                                           | Entry in `docs/DECISIONS.md`              |
| 3   | 1     | Mock ledger + mock client + mock reader + mock browser functions, with tests                                                  | P4, P5 and P3 build on them               |
| 4   | 2     | Providers (indexer, proof server, operator wallet)                                                                            | Connects to Midnight Preview              |
| 5   | 2     | Real reader: `getSellerState`, `listReviews`, `isReviewRecorded`                                                              | Reads P1's deployed contract              |
| 6   | 2     | Real operator client: `registerSeller`, `addCommitment`, `submitReviewServerSide` (if option C)                               | `/api/health` shows `midnight: "real"`    |
| 7   | 2     | Real browser `submitReview` per Decision 004 + `onStage`; `<ProofStep>` component in `apps/web/src/components/proof-step.tsx` | A real review is accepted; reuse rejected |
| 8   | 2     | Real browser `readSellerState`, `readReviews`; `contract-parity.test.ts`                                                      | P3's Verify button works on real data     |
| 9   | 3     | Retries, timeouts, friendly errors; measure proof time                                                                        | Proof time posted in chat                 |
| 10  | 4     | Demo step 4 (double review rejected) polished                                                                                 |                                           |

## Rules

- Never log the secret. Never send it anywhere except the proof path chosen in Decision 004.
- Function names and return shapes are fixed by `INTERFACES.md`.
- Never import anything from the optional anchor.
- If P1 changes the contract, re-run the parity test before merging.
