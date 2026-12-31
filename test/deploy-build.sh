#!/usr/bin/env bash
# Run with bash test/deploy-build.sh. The production checkout keeps node_modules
# across fast-forwards, so it can start a build without a newly added package.
set -euo pipefail

cd "$(dirname "$0")/.."
checkout=$(mktemp -d "${TMPDIR:-/tmp}/clowder-deploy.XXXXXXXX")
trap 'rm -rf "$checkout"' EXIT
cp -R package.json package-lock.json tsconfig.json vite.config.ts index.html src public "$checkout/"
cd "$checkout"

npm ci --include=dev --no-audit --no-fund
# Simulate the install from before the miniature town landed (#27).
rm -r node_modules/three node_modules/@types/three

npm run build
test -s dist/index.html
