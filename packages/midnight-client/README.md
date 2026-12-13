# packages/midnight-client · `@trusttag/midnight-client`

**Owner: P2 · Privacy Flow Lead.** Review buddy: P1. Code owner reviews: P2 + P1.

The only way the rest of the app talks to Midnight. Wraps P1's compiled contract with Midnight.js and gives everyone simple TypeScript functions, plus a mock that behaves the same.

## Public interface

Exactly as in `docs/INTERFACES.md` §4. Three entry points:

| Import                                                                                                      | Runs in | Needs a secret?          | Used by                              |
| ----------------------------------------------------------------------------------------------------------- | ------- | ------------------------ | ------------------------------------ |
| `@trusttag/midnight-client` → `createMidnightReader(env)`                                                   | Node    | No                       | P4 (server), P3 (optional anchor)    |
| `@trusttag/midnight-client` → `createMidnightClient(env)`                                                   | Node    | `MIDNIGHT_OPERATOR_SEED` | P4 (server) only                     |
| `@trusttag/midnight-client/browser` → `submitReview`, `readSellerState`, `readReviews`, `readSellerOnChain` | Browser | No                       | P5 (review page), P3 (Verify button) |

`readSellerState` and `readReviews` follow the design INTERFACES §4c. `readSellerOnChain` (counters + review hashes in one read) is kept as well, because P3's merged `<VerifyPanel>` already calls it.

Mode: server-side factories read `USE_MOCK_MIDNIGHT`; the browser entry reads `NEXT_PUBLIC_USE_MOCK_MIDNIGHT` (browsers can't see server env vars) and `NEXT_PUBLIC_API_URL` (default `http://localhost:4000/api`).

**Browser reads in real mode** go straight to the Midnight indexer, never through TrustTag's server, so "Verify independently" really is independent. They use `NEXT_PUBLIC_MIDNIGHT_NETWORK`, `NEXT_PUBLIC_MIDNIGHT_INDEXER_URL`, `NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL` and `NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS`, and load the contract runtime (WebAssembly) only in real mode. The Next.js build must allow WebAssembly imports:

```js
// apps/web/next.config.* (P4/P5)
webpack: (config) => {
  config.experiments = { ...config.experiments, asyncWebAssembly: true };
  return config;
},
```

**Decision 004 = option C** (`docs/DECISIONS.md`): in both mock and real mode, browser `submitReview` sends the pass to `POST /api/midnight/submit-review`. The server proves the review and pays the fee with the operator wallet, then forgets the secret. The browser never needs a wallet or a proof server.

## Using it

**Server (P4).** Create the client once and reuse it. In mock mode, every client and reader in the process shares one in-memory ledger.

```ts
import { createMidnightClient } from "@trusttag/midnight-client";
import { ServerSubmitReviewInput } from "@trusttag/shared";

const midnight = createMidnightClient(process.env); // USE_MOCK_MIDNIGHT=true for the mock

// POST /api/midnight/submit-review: validate, forward, never log or store the body.
const result = await midnight.submitReviewServerSide(
  ServerSubmitReviewInput.parse(req.body),
);

// GET /api/dev/midnight-ledger (only when USE_MOCK_MIDNIGHT=true, else 404; INTERFACES §6):
// → { reviews: MidnightReviewRecord[], sellers: { sellerKey, state: MidnightSellerState }[] }
const reviews = await midnight.listReviews();
const sellers = await Promise.all(
  sellerKeysFromYourDb.map(async (sellerKey) => ({
    sellerKey,
    state: await midnight.getSellerState(sellerKey),
  })),
);
res.json({ reviews, sellers });
```

**Browser (P5, P3).**

```ts
import {
  submitReview,
  readSellerOnChain,
} from "@trusttag/midnight-client/browser";

const result = await submitReview(
  { sellerKey, secret, rating, reviewHash },
  setStage,
);
// result.status: "accepted" | "already_used" | "invalid_pass" | "error"
```

**Progress UI (P5).** `apps/web/src/components/proof-step.tsx` (P2) shows the four stages in plain words and a clear message for each result:

```tsx
import { ProofStep } from "@/components/proof-step"; // or a relative path

const [stage, setStage] = useState<SubmitStage | null>(null);
const [result, setResult] = useState<SubmitReviewResult | null>(null);
// on submit: setResult(await submitReview(input, setStage));
<ProofStep stage={stage} result={result} />;
```

In real mode the server proves and submits in one request: median **24.0 s** on Preview, of which **3.8 s** is the proof (`bench:preview`, 5 runs). The browser shows `proving` for about 4 s, then `submitting` while Midnight confirms the transaction.

Errors: factories and operator calls throw `TrustTagError` (`VALIDATION_FAILED`, `SELLER_NOT_FOUND`, `CHAIN_UNAVAILABLE`). `submitReview` and `submitReviewServerSide` never throw; problems come back as `{ status: "error", message }` in plain English.

## Folder layout

```
packages/midnight-client/
├── README.md
├── package.json              # name @trusttag/midnight-client; exports "." and "./browser"
├── src/
│   ├── index.ts              # createMidnightReader, createMidnightClient, re-exports types
│   ├── browser.ts            # submitReview, readSellerState, readReviews, readSellerOnChain (browser-safe)
│   ├── types.ts              # MidnightReader, MidnightClient, MidnightReviewRecord, OnChainSellerVerificationData
│   ├── hashes.ts             # computeCommitment / computeNullifier = the contract's pureCircuits
│   ├── real/
│   │   ├── config.ts         # reads the Midnight env vars, names any missing one
│   │   ├── indexer.ts        # GraphQL queries (timeout, retry) + contractActions WebSocket
│   │   ├── ledger-state.ts   # decodes the contract state with the contract's own ledger()
│   │   ├── reader.ts         # real MidnightReader (counters, append-only review order)
│   │   ├── providers.ts      # operator wallet, indexer, proof server, zk keys (P1's wiring)
│   │   ├── contract-calls.ts # registerSeller / addCommitment / submitReview transactions
│   │   ├── wallet-state.ts   # save/restore the synced wallet (~/.trusttag/wallet-state)
│   │   ├── witnesses.ts      # private inputs for the circuits (shared with the parity test)
│   │   ├── browser-impl.ts   # real browser reads, straight from the indexer
│   │   ├── operator-client.ts# real MidnightClient: one write at a time, error mapping
│   │   └── operator-key-check.ts # is this seed the contract's operator key? (local only)
│   ├── cli/check-preview.ts  # `check:preview` setup check (read-only)
│   ├── cli/smoke-preview.ts  # `smoke:preview` real review flow on Preview (sends transactions)
│   ├── cli/wallet-sync.ts    # `wallet:sync` sync and save the operator wallet
│   ├── cli/bench-preview.ts  # `bench:preview` median review / proof times
│   └── mock/
│       ├── mock-ledger.ts    # in-memory ledger, same checks and order as the contract
│       ├── mock-client.ts    # MidnightClient on the mock ledger
│       ├── mock-reader.ts    # MidnightReader: in-process (inside the client) or over GET /api/dev/midnight-ledger
│       ├── ledger-snapshot.ts# answers reader questions from a ledger snapshot (browser-safe)
│       └── mock-browser.ts   # browser functions over the server routes
├── test/                     # vitest: hashes, mock ledger, mock client/reader, factories, browser,
│                             #   real reader/client (fakes), contract-parity.test.ts
└── docker-compose.proof-server.yml   # used by root `pnpm proof-server`
```

## How the mock behaves (so swapping to real changes nothing)

- **One mock ledger, inside the server process.** `createMidnightClient` in mock mode owns it. Everything else reaches it over HTTP: `createMidnightReader` and the browser reads use `GET /api/dev/midnight-ledger` (address from `NEXT_PUBLIC_API_URL`); browser `submitReview` uses `POST /api/midnight/submit-review`.
- Same `computeCommitment` / `computeNullifier` as real: both call the contract's own pure circuits (P1's test vectors pass).
- Same checks in the same order as the contract: seller registered → rating 1–5 → pass valid → pass unused. Error messages match the contract word for word.
- Review log indices start at 0 and only grow.
- `ChainRef`: `mock: true`, `txId: "mock-mn-<n>"`, `explorerUrl: null`.
- Browser `submitReview` waits ~1.5 s in the `proving` stage (mock only) so the UI shows progress.

## Commands

```bash
pnpm --filter @trusttag/shared build                # once after pulling: the tests import shared's dist/
pnpm proof-server                                   # from repo root: Docker proof server on :6300
pnpm --filter @trusttag/midnight-client test
pnpm --filter @trusttag/midnight-client typecheck
pnpm --filter @trusttag/midnight-client build
pnpm --filter @trusttag/midnight-client check:preview   # real-mode setup check (read-only)
pnpm --filter @trusttag/midnight-client wallet:sync     # sync + save the operator wallet (run before a demo)
pnpm --filter @trusttag/midnight-client bench:preview 5 # 5 real reviews on seller "p2-bench": median times (costs DUST)
pnpm --filter @trusttag/midnight-client smoke:preview   # real review end to end on Preview (seller "p2-smoke-test"; costs DUST)
```

## Real mode (Midnight Preview)

Set `USE_MOCK_MIDNIGHT=false` and these in the root `.env` (values: `contracts/midnight/README.md` → Deployments):

| Variable                                          | Used for                                                  |
| ------------------------------------------------- | --------------------------------------------------------- |
| `MIDNIGHT_NETWORK`                                | `preview`                                                 |
| `MIDNIGHT_INDEXER_URL`, `MIDNIGHT_INDEXER_WS_URL` | reads (reader needs only these + the address)             |
| `MIDNIGHT_CONTRACT_ADDRESS`                       | P1's deployed `VerifiedBuyers`                            |
| `MIDNIGHT_NODE_URL`, `PROOF_SERVER_URL`           | writes (operator client)                                  |
| `MIDNIGHT_OPERATOR_SEED`                          | **secret**, writes only; must be the key P1 deployed with |

Before the first real write:

```bash
pnpm --filter @trusttag/midnight-contract compile   # once: creates the proving keys (needs the compact CLI)
pnpm proof-server                                   # leave running
pnpm --filter @trusttag/midnight-client check:preview
```

`check:preview` is read-only and prints no secrets. It checks the proof server version, that the contract is on the indexer, that `MIDNIGHT_OPERATOR_SEED` is the contract's operator key (compared locally with the stored hash), and that the proving keys exist.

How real mode behaves:

- **Reads** need no secret. `listReviews` numbers reviews in the order they reached the ledger: the contract keeps them in an unordered Map, so the reader replays the contract's actions (WebSocket `contractActions`) once and caches the result.
- **The operator wallet** starts syncing as soon as `createMidnightClient` runs (server boot; not under `NODE_ENV=test`). A fresh sync took **969 s** on Preview; restoring saved state takes **7.9 s**. The state is saved after the first sync and after every write, in `~/.trusttag/wallet-state/` (folder 0700, file 0600, named by a hash). It is as private as the seed: never copy it into the repo. If it won't restore, it's deleted and the wallet syncs from scratch. Before a demo, run `wallet:sync`.
- **Writes** run one at a time (one wallet can't spend twice at once). Each takes about 24 s on Preview (see `DEMO_CHECKLIST.md` for measured times).
- **Time limits:** a write waits at most 120 s for earlier writes and a ready wallet. If that runs out, nothing was sent → `CHAIN_UNAVAILABLE` "still starting up", safe to retry. The transaction itself also gets 120 s. If that runs out, it **may still land** → `CHAIN_UNAVAILABLE` / `{status:"error"}` "may still go through, check before trying again". Don't blindly resend: a second `addCommitment` would count a second delivery.
- **Retries:** reads retry the indexer twice with backoff (250 ms, 500 ms). Of the writes, only `registerSeller` (harmless to repeat) is retried, twice, after 2 s and 5 s. It is never retried when the contract says the key isn't the operator's.
- `submitReviewServerSide` (Decision 004 = C) rejects a used pass from the ledger at once, without proving. Otherwise it proves on the server, and the secret is held in private state for that one call only.
- `ChainRef.explorerUrl` is `null`: there is no public Midnight Preview explorer we can link to. To see a transaction, query the indexer, e.g. `{ contractAction(address: "<MIDNIGHT_CONTRACT_ADDRESS>") { __typename transaction { hash block { height } } } }` at `MIDNIGHT_INDEXER_URL`.

## Demo

`DEMO_CHECKLIST.md`: what to run the day before and an hour before demo steps 3–4 on real Midnight, what to say while it proves, and what to do if something goes wrong.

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
| 8   | 2     | Real browser `readSellerState`, `readReviews`, `readSellerOnChain`; `contract-parity.test.ts`                                 | P3's Verify button works on real data     |
| 9   | 3     | Retries, timeouts, friendly errors; measure proof time                                                                        | Proof time posted in chat                 |
| 10  | 4     | Demo step 4 (double review rejected) polished                                                                                 |                                           |

## Rules

- Never log the secret. Never send it anywhere except the proof path chosen in Decision 004.
- Function names and return shapes are fixed by `INTERFACES.md`.
- Never import anything from the optional anchor.
- If P1 changes the contract, re-run the parity test before merging.
