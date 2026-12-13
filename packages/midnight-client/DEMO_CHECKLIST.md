# Demo checklist: steps 3–4 on real Midnight (P2)

Demo script (`docs/DEMO_SCRIPT.md`): **step 3** the buyer opens the SMS link on a phone, gives 5 stars, submits → "Proving you're a real buyer…" then "Review posted". **Step 4** the same link again → "This review pass has already been used".

Measured on Midnight Preview from a MacBook with the local proof server (`bench:preview`, median of 5 runs): a review takes **24 s**, of which **3.8 s** is the zero-knowledge proof. A reused pass is rejected in **0.2 s**, without a proof. A delivery (`addCommitment`) takes about **24 s**.

## The day before

- [ ] `.env` on the demo laptop has `USE_MOCK_MIDNIGHT=false`, `NEXT_PUBLIC_USE_MOCK_MIDNIGHT=false`, the Preview URLs, `MIDNIGHT_CONTRACT_ADDRESS` (+ `NEXT_PUBLIC_` copy) and `MIDNIGHT_OPERATOR_SEED`.
- [ ] `pnpm --filter @trusttag/midnight-contract compile` has been run once (proving keys exist).
- [ ] `pnpm proof-server` is running (Rancher Desktop on).
- [ ] `pnpm --filter @trusttag/midnight-client check:preview` → three `OK` lines.
- [ ] `pnpm --filter @trusttag/midnight-client smoke:preview` → `PASS` (one full review on the test seller `p2-smoke-test`).
- [ ] The operator wallet has DUST: smoke passing proves it. If a write fails with "try again", top up tNIGHT at https://faucet.preview.midnight.network/ for the address `check:preview`/`wallet:sync` logs, and wait for DUST to build up.

## One hour before

- [ ] `pnpm --filter @trusttag/midnight-client wallet:sync` → `WALLET READY`. This refreshes the saved wallet state in `~/.trusttag/wallet-state`, so the server starts in seconds rather than ~16 minutes.
- [ ] Start the server (P4). It starts syncing the wallet at boot; wait for the log line `Operator wallet ready` before step 1.
- [ ] **Phone:** the phone opens the web app over Wi-Fi, so `NEXT_PUBLIC_API_URL` must be the laptop's network address (e.g. `http://192.168.1.20:4000/api`), not `localhost`. Laptop and phone on the same Wi-Fi.
- [ ] Do one practice review on a test order; check the trust page shows it.
- [ ] Don't restart the server after this. If you must, run `wallet:sync` first or wait for `Operator wallet ready`.

## During steps 3–4

- Step 3: say what's happening while it proves: "We're making a zero-knowledge proof that this link belongs to one of the seller's real deliveries, without revealing which one. Midnight checks the proof and records the review. The proof itself takes under 4 seconds; most of the 24 seconds is the blockchain confirming it." (Decision 004 = C: the proof is made by our server with its proof server; the phone sends the pass and forgets it. Don't say "the phone proves".)
- Step 4: reopen the same link and submit. The answer is instant: the pass's nullifier is already on Midnight, so no proof is needed.

## If something goes wrong

| What you see                                           | What it means                               | Do this                                                                                                       |
| ------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| "TrustTag's Midnight wallet is still starting up"      | Server restarted without saved wallet state | Wait for `Operator wallet ready`; or switch to mocks (below)                                                  |
| "Midnight is slow to confirm. It may still go through" | Preview took over 120 s                     | Wait 30 s and refresh the trust page; don't resubmit the same link (it would say "already used" if it landed) |
| "Midnight is busy or unreachable"                      | Preview node/indexer or proof server down   | `check:preview`; restart `pnpm proof-server`; else switch to mocks                                            |
| Anything else for more than a minute                   | —                                           | Switch to mocks                                                                                               |

**Switch to mocks (30 s):** set `USE_MOCK_MIDNIGHT=true` and `NEXT_PUBLIC_USE_MOCK_MIDNIGHT=true`, restart server and web. Every page works the same; ChainRefs show "(demo)". Then play the backup video for the real-chain part.
