# packages/shared · `@trusttag/shared`

**Owner: P5.** Changes need the interface-change process (`docs/TEAM_WORKFLOW.md` §6). Code owner reviews: P5 + any affected owner.

The single source of truth in code for everything in `docs/INTERFACES.md`: types, zod schemas, hash helpers, constants and error codes. **It is the first PR merged in the project**, and everyone imports from it.

## What's inside

| File               | Contents                                                                                                              | INTERFACES section |
| ------------------ | --------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `src/constants.ts` | Ports, metadata label, couriers, limits, demo seller                                                                  | §10                |
| `src/errors.ts`    | `ERROR_CODES`, `TrustTagError`                                                                                        | §7                 |
| `src/hashes.ts`    | `newReviewPassSecret`, `sellerKeyFromSlug`, `hashOrder`, `hashReview`, review link helpers, `toRatingX100`, `isHex32` | §1, §3             |
| `src/schemas.ts`   | zod schemas + inferred types for every shared object and request body                                                 | §2, §6             |
| `src/index.ts`     | Re-exports everything                                                                                                 | —                  |

`computeCommitment` and `computeNullifier` are **not** here: they must use Midnight's own hash, so they live in `@trusttag/midnight-client`.

## Usage

```ts
import {
  hashReview,
  CreateOrderInput,
  type TrustSummary,
  TrustTagError,
} from "@trusttag/shared";

const body = CreateOrderInput.parse(req.body); // validates a request
const reviewHash = hashReview({ sellerSlug, rating, text });
```

## Commands

```bash
pnpm --filter @trusttag/shared test
pnpm --filter @trusttag/shared build
```

## Rules

- Works in both Node and the browser: no `fs`, no Node `crypto`. Hashing uses `@noble/hashes`.
- Every change updates `docs/INTERFACES.md` and its change log in the same PR.
- The test file pins example outputs of each hash. If a test vector changes, it's an interface change.
