#!/usr/bin/env bash
# Run every check before a phase counts as done:
#   bash scripts/verify.sh
# Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/5 Lint"
npm run lint

echo "2/5 Type check"
npx tsc --noEmit

echo "3/5 Data checks"
npx tsx --tsconfig tsconfig.json scripts/check-data.ts

echo "4/5 Production build"
npm run build

# Drives the real app in Chrome at phone, tablet and desktop sizes (see e2e/).
# Stop `npm run dev` first: the build above replaces files the dev server uses.
echo "5/5 End-to-end tests"
npx playwright test

echo "All checks passed."
