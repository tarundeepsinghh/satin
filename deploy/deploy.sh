#!/usr/bin/env bash
# Pull the latest main, build all three apps, migrate the database and reload.
# Run on the server from the repo root:  bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Pulling latest code"
git pull --ff-only

echo "→ Installing dependencies"
pnpm install --frozen-lockfile

echo "→ Building shared package, API and admin"
pnpm --filter @satin/shared build
pnpm --filter @satin/api build
# The admin's API address comes from apps/admin/.env.production and is baked into the static files.
pnpm --filter @satin/admin build

echo "→ Migrating the database"
pnpm --filter @satin/api db:migrate

echo "→ Reloading the API"
pm2 startOrReload deploy/ecosystem.config.cjs --only satin-api --update-env
for _ in $(seq 1 30); do curl -fs http://127.0.0.1:4100/health >/dev/null && break; sleep 1; done

echo "→ Building the storefront from the latest catalogue"
bash deploy/publish-site.sh --no-reload
pm2 startOrReload deploy/ecosystem.config.cjs --only satin-web --update-env
pm2 save

echo "✓ Deployed $(git rev-parse --short HEAD)"
