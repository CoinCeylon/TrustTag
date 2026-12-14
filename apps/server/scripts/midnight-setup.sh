#!/usr/bin/env bash
# Sets up TrustTag on real Midnight Preview with YOUR OWN wallet and YOUR OWN copy of the
# VerifiedBuyers contract. Run from anywhere in the repo:
#   bash apps/server/scripts/midnight-setup.sh
# Needs: Linux, macOS or WSL2; Node.js 22 + pnpm (corepack enable); Docker running; curl; openssl.
# Safe to re-run. Note: re-running the deploy step deploys a new contract.
# The wallet seed is written to .env only and is never printed.
set -euo pipefail

cd "$(dirname "$0")/../../.."

case "$(uname -s)" in
  MINGW* | MSYS* | CYGWIN*)
    echo "Please run this inside WSL2 (Ubuntu), not Git Bash: Midnight's Compact toolchain needs Linux or macOS."
    exit 1
    ;;
esac

COMPACT_INSTALLER="https://github.com/midnightntwrk/compact/releases/download/compact-v0.5.3/compact-installer.sh"
FAUCET_URL="https://faucet.preview.midnight.network/"
PROOF_SERVER_COMPOSE="packages/midnight-client/docker-compose.proof-server.yml"

step() { printf '\n==> %s\n' "$1"; }

# Sets KEY=value in .env (replaces the line or appends it). Works with GNU and BSD sed.
set_env() {
  if grep -q "^$1=" .env; then
    sed -i.bak "s|^$1=.*|$1=$2|" .env && rm -f .env.bak
  else
    printf '%s=%s\n' "$1" "$2" >> .env
  fi
}

step "1/7 Install and build (a few minutes)"
pnpm install
pnpm build

step "2/7 Settings file and database"
if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example (Midnight Preview URLs already filled in)."
fi
# Make sure .env ends with a newline before we append to it.
[ -z "$(tail -c1 .env)" ] || echo >> .env
pnpm --filter @trusttag/server db:push

step "3/7 Compact toolchain 0.37.0 and the contract's proving keys"
# Use Compact by its install path: on Windows, `compact` is also a built-in file-compression tool.
COMPACT_BIN="$HOME/.local/bin/compact"
if [ ! -x "$COMPACT_BIN" ]; then
  curl --proto '=https' --tlsv1.2 -LsSf "$COMPACT_INSTALLER" | sh
fi
"$COMPACT_BIN" update 0.37.0
# Put it first on the PATH so the contract's `compact compile` script finds this one.
export PATH="$HOME/.local/bin:$PATH"
pnpm --filter @trusttag/midnight-contract compile

step "4/7 Your Midnight wallet seed"
if grep -qE '^MIDNIGHT_OPERATOR_SEED=[0-9a-fA-F]{64}[[:space:]]*$' .env; then
  echo "Using the wallet seed already in .env."
else
  sed -i.bak '/^MIDNIGHT_OPERATOR_SEED=/d' .env && rm -f .env.bak
  printf 'MIDNIGHT_OPERATOR_SEED=%s\n' "$(openssl rand -hex 32)" >> .env
  echo "Created a new wallet seed and saved it in .env (keep .env private)."
fi
set_env USE_MOCK_MIDNIGHT false
set_env NEXT_PUBLIC_USE_MOCK_MIDNIGHT false
echo "Switched .env to real Midnight (USE_MOCK_MIDNIGHT=false)."

step "5/7 Midnight proof server (Docker, port 6300)"
docker compose -f "$PROOF_SERVER_COMPOSE" up -d
for _ in $(seq 1 60); do
  if curl -sf http://localhost:6300/version >/dev/null 2>&1; then break; fi
  sleep 2
done
curl -sf http://localhost:6300/version >/dev/null || {
  echo "The proof server did not start. Is Docker running?"
  exit 1
}
echo "Proof server is up."

step "6/7 Fund your wallet and deploy your own contract"
cat <<EOF
The deploy prints a line:   Operator address: mn_addr_preview1...
  1. Copy that address.
  2. Open $FAUCET_URL, paste it and request test tNIGHT (free).
  3. Leave this running: it waits for the funds, deploys your contract,
     and saves MIDNIGHT_CONTRACT_ADDRESS in .env.
EOF
pnpm --filter @trusttag/midnight-contract run deploy

step "7/7 Sync the wallet for the server (about 15 min the first time)"
pnpm --filter @trusttag/midnight-client wallet:sync

cat <<'EOF'

==> Done. Now start TrustTag, each command in its own terminal:
  pnpm --filter @trusttag/server dev
  pnpm --filter @trusttag/web dev
  pnpm --filter @trusttag/demo-shop dev
  pnpm --filter @trusttag/demo-courier dev
Wait for the server log "Operator wallet ready", then create the demo sellers:
  pnpm --filter @trusttag/server demo:setup
and open http://localhost:3000/demo
EOF
