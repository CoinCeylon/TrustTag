# apps/demo-shop · Demo seller's website

**Demo only. Not part of TrustTag.** Plays the website of a connected seller, Nimmi's Batiks, on its own address: **http://localhost:3001**. The page is plain HTML (`public/index.html`), like a real small shop's site, with TrustTag's one-line widget.

"Buy now" sends the order to the shop's own server (`POST /orders`). That server:

1. sends it to TrustTag's webhook, `POST /integrations/orders` (`docs/INTERFACES.md` §6);
2. books the parcel with the demo courier (`apps/demo-courier`, port 3002), without the buyer's phone or address. If the courier isn't running, the order still goes through.

## Run

```bash
pnpm --filter @trusttag/demo-shop dev     # or: build, then start
pnpm --filter @trusttag/demo-shop test
```

Needs the API (port 4000) and the website (port 3000, for the widget). Start `apps/demo-courier` too for the delivery step. Open `/?seller=<slug>` to play another seller.

**Settings** (from the repo-root `.env`, both optional): `NEXT_PUBLIC_API_URL` (where the webhook goes) and `WEB_BASE_URL` (where the widget comes from; the courier link uses the same host). The port is fixed.
