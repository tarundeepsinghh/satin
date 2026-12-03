#!/usr/bin/env bash
# Rebuild the storefront with the latest products and content from the admin, then swap it in.
# The admin's Publish button runs this through the API (SITE_REBUILD_COMMAND=bash ../../deploy/publish-site.sh);
# deploy.sh runs it with --no-reload. The new build goes to dist-next and replaces dist only when it succeeds,
# so a failed build leaves the live site untouched.
set -euo pipefail
cd "$(dirname "$0")/../apps/web"

pnpm sync
rm -rf dist-next
ASTRO_OUT_DIR=./dist-next pnpm build
rm -rf dist-old
if [ -d dist ]; then mv dist dist-old; fi
mv dist-next dist

# No --update-env: when the API runs this, its environment must not leak into the storefront process.
if [ "${1:-}" != "--no-reload" ]; then pm2 reload satin-web; fi
rm -rf dist-old
echo "✓ Storefront published"
