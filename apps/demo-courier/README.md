# apps/demo-courier · Demo courier's delivery tracking

**Demo only. Not part of TrustTag.** Plays the courier company's own system, Lanka Express, on its own address: **http://localhost:3002**. TrustTag's own rider page, for manual sellers, is still `/rider` on the website.

| Route                       | What it does                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------- |
| `GET /`                     | Dispatch page: parcels on the route, "Mark delivered"                                 |
| `GET /parcels`              | The parcels; the page asks every 2 seconds                                            |
| `POST /parcels`             | A shop's server books a parcel (a repeat returns the same one)                        |
| `POST /parcels/:id/deliver` | Sends TrustTag's webhook `POST /integrations/delivery-events`; on an error, try again |
| `DELETE /parcels`           | Clears the route                                                                      |

Parcels are kept in memory only, so a restart clears the route. TrustTag's answer to the webhook contains the demo SMS with the buyer's review pass; this server never reads, logs or forwards it.

## Run

```bash
pnpm --filter @trusttag/demo-courier dev     # or: build, then start
pnpm --filter @trusttag/demo-courier test
```

Needs the API (port 4000). Parcels come from `apps/demo-shop` (port 3001).

**Settings** (from the repo-root `.env`, both optional): `NEXT_PUBLIC_API_URL` (where the webhook goes) and `WEB_BASE_URL` (the shop link uses the same host). The port is fixed.
