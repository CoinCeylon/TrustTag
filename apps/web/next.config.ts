/** Next.js config. Loads the repo-root .env so the web and the server share one env file. */
import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/** The part of webpack's config this file changes. */
interface WebpackConfig {
  resolve?: Record<string, unknown>;
  experiments?: Record<string, unknown>;
  output?: { environment?: Record<string, unknown> } & Record<string, unknown>;
}

const repoRoot = path.resolve(process.cwd(), "../..");
// Same as the server's load-env.ts: shell variables win over the file. Must run here, before
// Next.js inlines the NEXT_PUBLIC_* values into the browser code.
const rootEnv = path.join(repoRoot, ".env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // No floating dev-mode badge: keeps demo screens and the backup video clean.
  devIndicators: false,
  // Monorepo: let Next.js follow workspace packages outside apps/web.
  outputFileTracingRoot: repoRoot,
  // Built with webpack (`--webpack` in package.json), not Turbopack, for two reasons:
  //  - P3's files import siblings as "./x.js" (TypeScript ESM style); map that to .ts/.tsx.
  //  - P2's real-mode browser reads load the Midnight contract runtime (WebAssembly).
  webpack: (config: WebpackConfig) => {
    config.resolve = {
      ...config.resolve,
      extensionAlias: { ".js": [".ts", ".tsx", ".js"] },
    };
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    // Every browser we support runs async/await, which the WebAssembly loader uses.
    config.output = {
      ...config.output,
      environment: { ...config.output?.environment, asyncFunction: true },
    };
    return config;
  },
  // Old address of the demo courier, now its own site (see src/app/demo-courier/route.ts).
  redirects: async () => [
    {
      source: "/demo-courier.html",
      destination: "/demo-courier",
      permanent: false,
    },
  ],
  // Don't let `next dev` write its own AGENTS.md: the repo's AI rules live in the root CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
