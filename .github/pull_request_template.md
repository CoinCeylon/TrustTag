## What

<!-- 1–3 lines: what this PR does. -->

## Role and task

<!-- e.g. P4 · Task 3 (sellers and orders) -->

## Interfaces touched

none <!-- or: link to the approved change request in #interfaces -->

## How to test

```bash
pnpm install
pnpm build
pnpm --filter <package> test
```

## Checklist

- [ ] Only files in my own folders changed (CODEOWNERS)
- [ ] `pnpm lint`, `pnpm typecheck` and the package's tests pass
- [ ] No secrets, seeds, mnemonics, phone numbers or addresses in code, tests or logs
- [ ] New dependencies (if any) listed here
- [ ] Folder `README.md` updated if scripts, env vars or how-to-run changed
