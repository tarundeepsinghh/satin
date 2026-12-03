#!/usr/bin/env bash
# Pull the latest main, build all three apps, migrate the database and reload.
# Run on the server from the repo root:  bash deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Pulling latest code"
git pull --ff-only

echo "→ Installing dependencies"
pnpm install --frozen-lockfile

echo "→ Building shared package, API, storefront and admin"
pnpm --filter @satin/shared build
pnpm --filter @satin/api build
pnpm --filter @satin/web build
# The admin's API address comes from apps/admin/.env.production and is baked into the static files.
pnpm --filter @satin/admin build

echo "→ Migrating the database"
pnpm --filter @satin/api db:migrate

echo "→ Reloading processes"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save

echo "✓ Deployed $(git rev-parse --short HEAD)"
