# Instructions for AI coding assistants (Cursor, Copilot, ChatGPT, Gemini, others)

This repo's AI rules are in **[`CLAUDE.md`](CLAUDE.md)**. They apply to every AI assistant, not only Claude. Read and follow that file in full before making any change.

Short version:

1. Find out which role (P1–P5) your user is, and only edit their folders.
2. Read `docs/INTERFACES.md` first; never invent or change a function, route, type, env var or hash format.
3. Use other parts only through `@trusttag/*` package entry points, and their mocks when not ready.
4. TypeScript strict, pnpm, Node 22, zod, Vitest. No secrets in files. Test networks only.
5. Finish with tests passing, the folder README updated, and a summary + commit message.
