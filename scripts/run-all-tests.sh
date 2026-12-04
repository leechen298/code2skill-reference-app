#!/usr/bin/env bash
# Aggregate test runner for code2skill-reference-app.
#
# Runs, in order:
#   1. Backend pytest
#   2. Frontend unit/component tests (vitest)
#   3. Frontend production build (tsc + vite)
#   4. Browser tests (search, create and edit)
#
# Any layer that fails causes a non-zero overall exit code.
# Each layer prints its own command and exit code.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

step() {
  echo ""
  echo "=========================================================="
  echo "== $1"
  echo "=========================================================="
}

overall=0

step "1/4 Backend tests (pytest)"
(
  cd "$ROOT/backend" || exit 1
  if [[ -f .venv/bin/activate ]]; then
    # shellcheck disable=SC1091
    . .venv/bin/activate
  fi
  python -m pytest
)
backend_rc=$?
echo "backend pytest exit code: $backend_rc"
[[ $backend_rc -ne 0 ]] && overall=1

step "2/4 Frontend tests (vitest)"
(
  cd "$ROOT/frontend" || exit 1
  npm run test
)
frontend_test_rc=$?
echo "frontend tests exit code: $frontend_test_rc"
[[ $frontend_test_rc -ne 0 ]] && overall=1

step "3/4 Frontend production build"
(
  cd "$ROOT/frontend" || exit 1
  npm run build
)
build_rc=$?
echo "frontend build exit code: $build_rc"
[[ $build_rc -ne 0 ]] && overall=1

step "4/4 Browser tests (employee workflows)"
(
  cd "$ROOT/e2e" || exit 1
  npm test
)
e2e_rc=$?
echo "e2e exit code: $e2e_rc"
[[ $e2e_rc -ne 0 ]] && overall=1

echo ""
echo "=========================================================="
echo "== Aggregate result"
echo "== backend pytest: $backend_rc"
echo "== frontend tests: $frontend_test_rc"
echo "== frontend build: $build_rc"
echo "== e2e: $e2e_rc"
echo "== overall: $overall"
echo "=========================================================="

exit "$overall"
