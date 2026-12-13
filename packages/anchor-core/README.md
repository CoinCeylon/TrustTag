# packages/anchor-core · `@trusttag/anchor-core`

**Owner: P3 · Trust and Verification Lead.** Part of the **optional** Cardano anchor.

The anchor's maths, with no network code and no chain SDKs: it turns the list of reviews on Midnight into one short fingerprint (a Merkle root) and defines the checkpoint the anchor writes to Cardano. Works in Node and in the browser.

> **One-way rule.** The product never imports this package. Only `apps/anchor` and `apps/web/src/optional` do. Deleting this folder must not break anything else.

## Public interface

```ts
import {
  type ReviewLogEntry,        // { sellerKey, nullifier, reviewHash, rating }, one Midnight review record
  sortReviewLog, entriesForSeller,
  merkleRoot, EMPTY_ROOT,     // the fingerprint of a whole review log
  inclusionProof, verifyInclusion, rootFromProof,
  buildCheckpoint, parseCheckpoint, checkCheckpoint,
  ANCHOR_METADATA_LABEL,      // 7374
} from '@trusttag/anchor-core';
```

## Fingerprint format (v1)

This is the exact format. Any other implementation must produce the pinned test vectors below.

1. **Entries.** One per record in the VerifiedBuyers contract's public `reviews` map (`nullifier → { sellerKey, reviewHash, rating }`). All hashes are `Hex32` (64 lowercase hex characters).
2. **Order.** Sort by `nullifier`, ascending. Nullifiers are unique.
3. **Leaf.** `sha256(0x00 || utf8("trusttag:anchor:leaf:v1|" + sellerKey + "|" + nullifier + "|" + reviewHash + "|" + rating))`
4. **Node.** `sha256(0x01 || left || right)` (raw 32-byte values). If a level has an odd number of nodes, the last one moves up unchanged.
5. **Empty log.** `sha256(utf8("trusttag:anchor:empty:v1"))`

## Checkpoint format (v1)

Written by `apps/anchor` as Cardano transaction **metadata, label `7374`** (label `7373` is the delivery receipt in `docs/INTERFACES.md`). No smart contract is involved.

```json
{ "v": 1, "t": "anchor", "net": "preview", "c": "<midnight contract address>",
  "h": 123456, "n": 3, "r": "<merkle root>", "at": "2026-12-13T08:00:00.000Z" }
```

| Field | Meaning |
| --- | --- |
| `v`, `t` | Format version and type, always `1` and `"anchor"` |
| `net` | Midnight network (`preview` or `preprod`) |
| `c` | VerifiedBuyers contract address |
| `h` | Midnight block height the review log was read at, so anyone can re-read the same state |
| `n` | Number of reviews in the log |
| `r` | Merkle root of the log |
| `at` | When the checkpoint was made (ISO 8601 UTC) |

Every string is at most 64 bytes, Cardano's limit for one metadata string.

## Test vectors

| Input | Result |
| --- | --- |
| Empty log | `309c6a14eeb8150c92c6216943974b578aecbdcddb893712db87402bee160e23` |
| The 3-review log in `test/fixtures.ts` | `05b2b715fe392b67bf891f824fcfa7c5c8b8c34d32032caed23cfe30697e7cfb` |

Both were checked against a separate Python implementation.

## Commands

```bash
pnpm --filter @trusttag/shared build        # once, anchor-core imports it
pnpm --filter @trusttag/anchor-core test
pnpm --filter @trusttag/anchor-core typecheck
pnpm --filter @trusttag/anchor-core build
```

## Done when

- [x] Review log, Merkle root, inclusion proofs and checkpoint format, with tests
- [x] Test vectors pinned and cross-checked
- [ ] Format confirmed by the team as `docs/ANCHOR.md` (proposal to post in `#interfaces`)
