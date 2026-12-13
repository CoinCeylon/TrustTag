import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globalSetup: ["test/global-setup.ts"],
    // Importing @trusttag/midnight-client loads the wallet SDK (~3 s, see PR #28 review).
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
