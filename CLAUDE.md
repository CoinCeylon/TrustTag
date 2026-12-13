# Rules for AI assistants working on TrustTag

You are helping one member of a five-person hackathon team. Five different people, each with their own AI, are working in this repo at the same time. **Consistency matters more than cleverness.** Follow these rules exactly.

## 1. Before you write any code

1. Ask the user which role they are (P1–P5) if they have not said. Their folders are listed in the root `README.md` → "The five roles".
2. Read, in this order:
   - `docs/INTERFACES.md` (the contract between all parts; never contradict it)
   - `docs/ARCHITECTURE.md`
   - the `README.md` of every folder you are about to touch
3. If the task needs something that is not in `docs/INTERFACES.md`, **stop and tell the user**. Do not invent a new function, route, field, env var or hash format.

## 2. What you may and may not change

- **Only edit files inside the user's own folders** (see the roles table and `.github/CODEOWNERS`).
- **Never edit `packages/shared` or `docs/INTERFACES.md`** unless the user is P5 _and_ says the team approved an interface change. For everyone else: write the proposed change as text for the user to post in the team chat.
- Never edit another role's folder, even to "fix" something. Write an issue description for the user instead.
- Never change root config files (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.nvmrc`, `.github/*`) unless the user is P4 and says the team agreed.
- Never rename or move folders.

## 3. Using other people's parts

- Import other parts **only through their package entry point**: `@trusttag/shared`, `@trusttag/midnight-client`, `@trusttag/cardano-client`. Never import from another package's `src/` internals.
- Call functions with **exactly** the names, arguments and return types in `docs/INTERFACES.md`.
- If the real implementation is not ready, use the mock: set `USE_MOCK_MIDNIGHT=true` / `USE_MOCK_CARDANO=true`. Never write your own replacement for someone else's package.
- Hashes, IDs and the review pass secret are created **only** by the helpers named in `docs/INTERFACES.md` §3. Never re-implement a hash.

## 4. Tech choices (fixed; do not suggest alternatives)

| Area            | Choice                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------- |
| Language        | TypeScript, `strict: true`, ES modules                                                             |
| Runtime         | Node.js 22 (see `.nvmrc`), inside WSL2 on Windows                                                  |
| Package manager | pnpm workspaces. Never use npm or yarn to add packages                                             |
| Validation      | `zod` schemas from `@trusttag/shared`                                                              |
| Server          | Express 4, SQLite via Prisma                                                                       |
| Web             | Next.js (App Router), Tailwind CSS                                                                 |
| Tests           | Vitest (TypeScript), `aiken check` (Cardano), the Compact test setup from Midnight docs (Midnight) |
| Cardano         | Aiken contracts, Mesh SDK (`@meshsdk/core`), Blockfrost, Preprod network                           |
| Midnight        | Compact, Midnight.js, local proof server on port 6300, Midnight Preview                            |
| Formatting      | Prettier defaults + ESLint recommended; run `pnpm lint` before committing                          |

Midnight versions must match the official support matrix (at the time of writing: Compact toolchain 0.37.0 (language 0.29), proof server 9.0.2, Midnight.js 6.0.0; network: Midnight **Preview**). P1 pins them; do not change them.

Adding a new dependency: only inside the user's own package, only if necessary, and mention it in the pull request description.

## 5. Code style

- Files: `kebab-case.ts`. Types and React components: `PascalCase`. Functions and variables: `camelCase`. Constants: `UPPER_SNAKE_CASE`.
- Every exported function has a one-line JSDoc comment saying what it does.
- `async`/`await`, no raw `.then()` chains.
- Errors: throw `TrustTagError` from `@trusttag/shared` with a code from `ERROR_CODES`. HTTP errors use the shape in `docs/INTERFACES.md` §6.
- No `any`. No `console.log` left in committed code; use the `logger` in each app.
- Money is in LKR as an integer (`priceLkr: 2500`). Ratings are integers 1–5. Dates are ISO 8601 strings in UTC.
- Keep functions small. Prefer clear over clever; the whole team is new to blockchain and must be able to read your code.

## 6. Secrets and safety

- **Never write a real seed phrase, private key, mnemonic, Blockfrost key or wallet file into any tracked file.** Read them from `process.env` only. If you need a new env var, it must already be in `.env.example`; if it isn't, stop and tell the user (it is an interface change).
- Test networks only: Cardano Preprod and Midnight Preview. Never mainnet.
- Never log a review pass secret, phone number or address.
- The review pass secret must never be stored by the server (see `docs/ARCHITECTURE.md` § Privacy rules).

## 7. Tests and finishing a task

- Add or update tests for every function you add. `pnpm test` must pass in the package you changed.
- Run `pnpm lint` and `pnpm typecheck`.
- Update the folder's `README.md` if you add a script, env var use, or change how to run it.
- Finish by giving the user: a summary of what changed, the files touched, how to test it, and a suggested commit message.

## 8. Git

- Don't commit directly to `main`. Work on a branch named `p<N>/<short-task>`, e.g. `p2/prove-review`, and open a pull request.
- **Self-merge is allowed.** No approval is needed. If the user asks, squash-merge the PR yourself once it has no conflicts and CI passes (if CI exists), then delete the branch. Reviews are welcome but optional.
- Commit messages: Conventional Commits with the role as scope, e.g. `feat(p2): add proveAndSubmitReview`, `fix(p4): reject duplicate deliveries`.
- Small commits. One pull request per task, filling in `.github/pull_request_template.md` if it exists.

## 9. When unsure

Ask the user a short question rather than guessing. A wrong guess here breaks four other people's work.
