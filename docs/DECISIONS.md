# Decision log

Record every technical decision that affects more than one person, so nobody re-argues it later. Newest first. Only the owner of the decision writes the entry; anyone can link to it.

| # | Date | Decision | Why | Owner | Affects |
| --- | --- | --- | --- | --- | --- |
| 004 | Phase 0 | _(P2 fills in)_ How the buyer's review proof is produced and who pays the Midnight fee. Options: **A** browser proves via the proof server, operator wallet balances and submits; **C** fallback: server route `/api/midnight/submit-review` proves and submits, secret discarded immediately | Buyers have no wallet | P2 | P4, P5 |
| 003 | Day 1 | Delivery receipts on Cardano are signed metadata transactions (label 7373), not a validator | Simpler; courier signature is enough proof for the demo | P3 | P4 |
| 002 | Day 1 | Midnight is the core, Cardano is the top layer with a switch (`ENABLE_CARDANO`) | Midnight alone gives a working product; Cardano adds the hybrid bonus and public archive | All | All |
| 001 | Day 1 | Monorepo, pnpm, TypeScript, Node 22, WSL2 for everyone | Midnight tools are Linux-only; one setup avoids "works on my machine" | All | All |

## Known simplifications to fix after the hackathon

- Server briefly sees the review pass secret when creating it → generate it on the courier's device or with the buyer's own wallet.
- Proofs use a proof server we run → buyer's own device or Lace's local proof server.
- Seller login is simplified → phone OTP login.
- SMS is mocked → Dialog / Twilio SMS API.
- Courier is mocked → partner courier API integration.
