#!/usr/bin/env bash
# Run every check before a phase counts as done:
#   bash scripts/verify.sh
# Stops at the first failure.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/4 Lint"
npm run lint

echo "2/4 Type check"
npx tsc --noEmit

echo "3/4 Data checks"
npx tsx --tsconfig tsconfig.json scripts/check-data.ts

echo "4/4 Production build"
npm run build

echo "All checks passed."
