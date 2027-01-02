#!/usr/bin/env bash
set -euo pipefail

echo "=== [1/3] TypeScript check (tsc --noEmit) ==="
TSC_OUTPUT=""
if TSC_OUTPUT="$(npx tsc --noEmit 2>&1)"; then
  echo "PASS: tsc --noEmit"
else
  UNEXPECTED_TSC="$(echo "$TSC_OUTPUT" | grep -E "error TS[0-9]+" | grep -vE "src/components/animated-icon\.web\.tsx\(5,21\): error TS2307: Cannot find module '\./animated-icon\.module\.css'|src/constants/theme\.ts\(1,8\): error TS2882: Cannot find module or type declarations for side-effect import of '@/global\.css'" || true)"
  if [[ -n "$UNEXPECTED_TSC" ]]; then
    echo "FAIL: unexpected TypeScript errors:"
    echo "$UNEXPECTED_TSC"
    exit 1
  fi
  echo "WARN: ignored 2 known existing CSS declaration errors in tsc:"
  echo "$TSC_OUTPUT" | grep -E "error TS[0-9]+"
  echo "PASS (with known CSS exclusions): tsc --noEmit"
fi

echo "=== [2/3] ESLint (npm run lint) ==="
npm run lint
echo "PASS: eslint"

echo "=== [3/3] Unit tests (node:test) ==="
node --test scripts/test-*.mjs
echo "PASS: node:test"

echo "=== VERIFY OK ==="
