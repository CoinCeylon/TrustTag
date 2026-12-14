# Multi-service image for TrustTag (server, web, demo shop, demo courier, and optional Cardano anchor).
# Uses Debian bookworm-slim + Node 22 (matches .nvmrc) for Prisma SQLite and Midnight SDK support.
FROM node:22-bookworm-slim AS base

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:/root/.local/bin:$PATH"

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl openssl xz-utils \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare pnpm@10.28.0 --activate

WORKDIR /app

# ── Install workspace dependencies (cached until lockfile or package.json changes) ──
FROM base AS deps

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/anchor-core/package.json packages/anchor-core/package.json
COPY packages/midnight-client/package.json packages/midnight-client/package.json
COPY contracts/midnight/package.json contracts/midnight/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/server/prisma/schema.prisma apps/server/prisma/schema.prisma
COPY apps/web/package.json apps/web/package.json
COPY apps/anchor/package.json apps/anchor/package.json
COPY apps/demo-shop/package.json apps/demo-shop/package.json
COPY apps/demo-courier/package.json apps/demo-courier/package.json

RUN pnpm install --frozen-lockfile

# ── Build every workspace package, Prisma client, and Next.js production bundle ──
FROM deps AS build

# Set COMPILE_MIDNIGHT_KEYS=true when building for real Midnight proving (--profile real).
ARG COMPILE_MIDNIGHT_KEYS=false

# Public browser settings inlined into apps/web at build time (no secrets here).
ARG NEXT_PUBLIC_API_URL=http://localhost:4000/api
ARG NEXT_PUBLIC_USE_MOCK_MIDNIGHT=true
ARG NEXT_PUBLIC_MIDNIGHT_NETWORK=preview
ARG NEXT_PUBLIC_MIDNIGHT_INDEXER_URL=https://indexer.preview.midnight.network/api/v4/graphql
ARG NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL=wss://indexer.preview.midnight.network/api/v4/graphql/ws
ARG NEXT_PUBLIC_MIDNIGHT_NODE_URL=https://rpc.preview.midnight.network
ARG NEXT_PUBLIC_PROOF_SERVER_URL=http://localhost:6300
ARG NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=d56b837bed4cc2ea6ab5d0bd2bf536241dee2df495bb23f78893368a2dd56acd
ARG NEXT_PUBLIC_ENABLE_CARDANO=false
ARG NEXT_PUBLIC_ENABLE_ANCHOR=false
ARG NEXT_PUBLIC_ANCHOR_API_URL=http://localhost:4100

ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_USE_MOCK_MIDNIGHT=$NEXT_PUBLIC_USE_MOCK_MIDNIGHT \
    NEXT_PUBLIC_MIDNIGHT_NETWORK=$NEXT_PUBLIC_MIDNIGHT_NETWORK \
    NEXT_PUBLIC_MIDNIGHT_INDEXER_URL=$NEXT_PUBLIC_MIDNIGHT_INDEXER_URL \
    NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL=$NEXT_PUBLIC_MIDNIGHT_INDEXER_WS_URL \
    NEXT_PUBLIC_MIDNIGHT_NODE_URL=$NEXT_PUBLIC_MIDNIGHT_NODE_URL \
    NEXT_PUBLIC_PROOF_SERVER_URL=$NEXT_PUBLIC_PROOF_SERVER_URL \
    NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS=$NEXT_PUBLIC_MIDNIGHT_CONTRACT_ADDRESS \
    NEXT_PUBLIC_ENABLE_CARDANO=$NEXT_PUBLIC_ENABLE_CARDANO \
    NEXT_PUBLIC_ENABLE_ANCHOR=$NEXT_PUBLIC_ENABLE_ANCHOR \
    NEXT_PUBLIC_ANCHOR_API_URL=$NEXT_PUBLIC_ANCHOR_API_URL \
    NEXT_TELEMETRY_DISABLED=1

COPY packages ./packages
COPY contracts ./contracts
COPY apps ./apps

# Optional: compile Compact proving keys (gitignored in repo; required only for real Midnight mode).
RUN if [ "$COMPILE_MIDNIGHT_KEYS" = "true" ]; then \
      curl --proto '=https' --tlsv1.2 -LsSf https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.3/compact-installer.sh | sh \
      && compact update 0.37.0 \
      && pnpm --filter @trusttag/midnight-contract compile; \
    fi

RUN pnpm build \
  && mkdir -p /data /anchor-data /root/.trusttag/wallet-state

EXPOSE 3000 3001 3002 4000 4100
