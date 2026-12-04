#!/usr/bin/env bash
# Reset demo data for the Employee Assignment Console backend.
#
# Usage:
#   ./scripts/reset-demo-data.sh            # run locally
#   COMPOSE=1 ./scripts/reset-demo-data.sh  # run inside the backend docker compose service
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ "${COMPOSE:-}" == "1" ]]; then
  cd "$ROOT"
  exec docker compose exec -T backend python -m app.db.reset
fi

cd "$ROOT/backend"
if [[ -x .venv/bin/python ]]; then
  exec .venv/bin/python -m app.db.reset
fi

exec python3 -m app.db.reset
