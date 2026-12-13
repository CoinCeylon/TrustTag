/** Next.js config. Loads the repo-root .env so the web and the server share one env file. */
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

const repoRoot = path.resolve(process.cwd(), "../..");
loadEnvConfig(repoRoot);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No floating dev-mode badge: keeps demo screens and the backup video clean.
  devIndicators: false,
  // Monorepo: let Next.js follow workspace packages outside apps/web.
  turbopack: { root: repoRoot },
  outputFileTracingRoot: repoRoot,
  // Don't let `next dev` write its own AGENTS.md: the repo's AI rules live in the root CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
