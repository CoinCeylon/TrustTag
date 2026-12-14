# Decision log

Record every technical decision that affects more than one person, so nobody re-argues it later. Newest first. Only the owner of the decision writes the entry; anyone can link to it.

| # | Date | Decision | Why | Owner | Affects |
| --- | --- | --- | --- | --- | --- |
| 005 | 2026-12-14 | The demo shop and demo courier are separate sites (`apps/demo-shop` on port 3001, `apps/demo-courier` on port 3002), each with a small server that sends the webhooks | They play other companies' systems, so the demo shows them apart from TrustTag; webhooks come from a server, as in real life, and need no CORS change | P1 | P4, P5 |
| 004 | 2026-12-13 | **Option C.** The buyer's browser calls `submitReview`, which sends `{sellerKey, secret, rating, reviewHash}` to `POST /api/midnight/submit-review`. The server's `submitReviewServerSide` builds the call, proves it on the proof server and pays the DUST fee with the operator wallet. The secret is used only in memory for that call, then discarded: never stored or logged. Same route in mock and real mode. Option A (browser proves, operator pays only the fee) is possible and is the post-hackathon path, but was not chosen now. | **A is possible:** Midnight's [DUST sponsorship](https://docs.midnight.network/guides/dust-sponsorship) lets one wallet pay the fee for a transaction another party proved. Wallet SDK 2.0.1's `WalletFacade` has `balanceUnboundTransaction` / `balanceFinalizedTransaction` with `tokenKindsToBalance: ['dust']`, Midnight.js 6.0.0 keeps `proveTx` separate from `balanceTx` ([Midnight.js](https://docs.midnight.network/sdks/official/midnight-js)), and proof server 9.0.2 allows browser (CORS) calls ([local proving](https://docs.midnight.network/guides/local-proving)). **Why C anyway:** (1) A needs a new "pay for this proven tx" server route that isn't in `INTERFACES.md`, plus the Midnight.js WASM runtime and a ~22 MB proving key on the buyer's phone. (2) Phones have no local proof server, so in A the secret still goes to a proof server we run: no real privacy gain for the demo. (3) An end-to-end test of A needs the funded operator wallet, so it can't be timeboxed in Phase 0. C reuses the operator wallet and providers that `registerSeller` already needs. | P2 | P4, P5 |
| 003 | Day 1 | Delivery receipts on Cardano are signed metadata transactions (label 7373), not a validator | Simpler; courier signature is enough proof for the demo | P3 | P4 |
| 002 | Day 1 | Midnight is the core, Cardano is the top layer with a switch (`ENABLE_CARDANO`) | Midnight alone gives a working product; Cardano adds the hybrid bonus and public archive | All | All |
| 001 | Day 1 | Monorepo, pnpm, TypeScript, Node 22, WSL2 for everyone | Midnight tools are Linux-only; one setup avoids "works on my machine" | All | All |

## Known simplifications to fix after the hackathon

- Server briefly sees the review pass secret when creating it → generate it on the courier's device or with the buyer's own wallet.
- Proofs use a proof server we run → buyer's own device or Lace's local proof server.
- Seller login is simplified → phone OTP login.
- SMS is mocked → Dialog / Twilio SMS API.
- Courier is mocked → partner courier API integration.
