# TrustTag

**Verified, anonymous, undeletable reviews for social-media sellers in Sri Lanka.**

A seller ships through a partner courier. The courier confirms delivery. Only that buyer can then leave a review: anonymously (proven with a zero-knowledge proof on **Midnight**) and permanently (archived on **Cardano**). The seller gets one trust link and badge to post on Facebook, Instagram, WhatsApp or their own website.

Built for **UniHack 2026** by a team of five. Test networks only, no real money.

---

## Read these first (humans and AIs)

| File | What it is | Who must read it |
| --- | --- | --- |
| [`CLAUDE.md`](CLAUDE.md) | Rules every AI assistant follows in this repo | Everyone's AI, every session |
| [`docs/INTERFACES.md`](docs/INTERFACES.md) | **The contract between all parts.** Function names, types, API routes, hashes, env vars | Everyone before writing code |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | How the parts fit and what data goes where | Everyone |
| [`docs/TEAM_WORKFLOW.md`](docs/TEAM_WORKFLOW.md) | Roles, phases, when we talk, Git rules, how to change an interface | Everyone |
| [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) | The 3-minute demo we are building towards | Everyone |
| `README.md` in each folder | What that folder owns, its public functions, how to run it, when it's done | The folder's owner and their AI |

If a README and your AI disagree, **the README wins**. If two READMEs disagree, **`docs/INTERFACES.md` wins**, and you raise it in the team chat.

---

## The five roles

| ID | Role | Owns (folders) | Also responsible for |
| --- | --- | --- | --- |
| **P1** | Midnight Contract Lead | `contracts/midnight` | Contract tests, deploy script, privacy explanation in the pitch |
| **P2** | Privacy Flow Lead | `packages/midnight-client` | Proof server setup for everyone, buyer proof in the browser, Midnight mock |
| **P3** | Cardano Lead | `contracts/cardano`, `packages/cardano-client` | Cardano mock, explorer links, badge token |
| **P4** | Server and Integration Lead | `apps/server` | Mock courier + SMS, relay between chains, fraud flags, merging + CI, end-to-end runs |
| **P5** | Product, Frontend and Shared Contracts | `apps/web` (built mostly with AI), `packages/shared`, `docs/` | Owner of `docs/INTERFACES.md`, end-to-end tests, pitch deck, demo |

Nobody owns "the whole frontend" by hand: P5 generates `apps/web` with AI from the page specs in `apps/web/README.md`, and spends the saved time on the shared contracts, testing and the pitch. Others may add their own UI pieces (e.g. P2 owns the proof step component).

---

## Folder map

```
trusttag/
├── CLAUDE.md                 # AI rules (all AIs)
├── AGENTS.md                 # pointer for non-Claude AIs
├── README.md                 # this file
├── .env.example              # every environment variable, no real values
├── .nvmrc                    # Node version (22)
├── package.json              # pnpm workspace root
├── pnpm-workspace.yaml
├── .github/
│   ├── CODEOWNERS            # who must review which folder
│   └── pull_request_template.md
├── docs/
│   ├── INTERFACES.md         # THE contract between parts (owner: P5)
│   ├── ARCHITECTURE.md
│   ├── TEAM_WORKFLOW.md
│   └── DEMO_SCRIPT.md
├── packages/
│   ├── shared/               # P5 · types, zod schemas, hash helpers, constants
│   ├── midnight-client/      # P2 · TypeScript wrapper around the Midnight contract (+ mock)
│   └── cardano-client/       # P3 · TypeScript wrapper around Cardano (+ mock)
├── contracts/
│   ├── midnight/             # P1 · Compact contract: VerifiedBuyers
│   └── cardano/              # P3 · Aiken contracts: review_vault, trust_badge
└── apps/
    ├── server/               # P4 · REST API, database, relay, mock courier, mock SMS
    └── web/                  # P5 · Next.js: dashboard, trust page, review page, widget
```

---

## Quick start

> **Windows users: develop inside WSL2 (Ubuntu).** Midnight's Compact compiler and proof server are Linux-only. Give WSL2 at least 4 GB of memory, or proof generation crashes. See [`docs/TEAM_WORKFLOW.md`](docs/TEAM_WORKFLOW.md#1-machine-setup).

```bash
nvm install 22 && nvm use 22
corepack enable              # gives you pnpm
pnpm install
cp .env.example .env         # fill in your own keys; never commit .env

# Run everything on mocks (no blockchain needed):
USE_MOCK_MIDNIGHT=true USE_MOCK_CARDANO=true pnpm dev

# Proof server (needed when USE_MOCK_MIDNIGHT=false):
pnpm proof-server            # runs the Docker image on port 6300
```

| Service | URL |
| --- | --- |
| Website | http://localhost:3000 |
| Server API | http://localhost:4000/api |
| Midnight proof server | http://localhost:6300 |

---

## Day 1: from these files to a working repo

1. **P4** commits these files to `main` as they are (first commit).
2. **P5** fills in the real GitHub usernames in `.github/CODEOWNERS`, and the real dates in `docs/TEAM_WORKFLOW.md` §3.
3. **P4** opens Claude Code in the repo (inside WSL2) and runs this prompt on branch `p4/scaffold`:

   ```
   I am P4 on the TrustTag team. Read CLAUDE.md, README.md, every file in docs/,
   and every README.md in apps/, packages/ and contracts/.
   Scaffold the monorepo exactly as described there:
   - each package/app gets its package.json (names and exports as documented),
     tsconfig extending tsconfig.base.json, src/ with empty files from its folder layout,
     each exported function stubbed to throw TrustTagError('INTERNAL', 'not implemented'),
     and a placeholder test.
   - Do NOT change packages/shared/src, docs/, CLAUDE.md, or any README.
   - Add ESLint (flat config) + Prettier, and a GitHub Actions workflow running
     pnpm install, lint, typecheck and test on every pull request.
   - Make `pnpm install`, `pnpm typecheck` and `pnpm test` pass.
   Give me the file list and a commit message when done.
   ```
4. Everyone pulls `main`, does the machine setup in `docs/TEAM_WORKFLOW.md` §1, and confirms `pnpm test` passes.
5. Hold **Sync 1 (interface freeze)**. Then each person starts task 1 in their folder README.

## The rule that keeps us out of disputes

1. **Interfaces first, code second.** Every function and route another person calls is written in `docs/INTERFACES.md` and typed in `packages/shared`. Build to those exact names and shapes.
2. **Mock first.** Every package ships a mock with the same interface, so nobody waits for anybody.
3. **Stay in your folder.** Need a change in someone else's part? Open an issue and tag them. Never edit their folder.
4. **Changing an interface is a team decision**, not an AI decision. Process: `docs/TEAM_WORKFLOW.md` § Interface changes.
