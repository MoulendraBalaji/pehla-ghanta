#!/usr/bin/env bash
# End-to-end smoke test from outside the container. Safe to run after every phase.
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE=(docker compose)
BASE_URL="http://localhost:3000"

cleanup() {
  "${COMPOSE[@]}" down --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

cleanup
"${COMPOSE[@]}" up --build -d

healthy=0
for _ in $(seq 1 90); do
  if curl -fsS "${BASE_URL}/api/health" >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 1
done
if [ "$healthy" -ne 1 ]; then
  echo "verify.sh: FAIL - service did not become healthy"
  "${COMPOSE[@]}" ps
  "${COMPOSE[@]}" logs --tail=50
  exit 1
fi

root_html="$(curl -fsS "${BASE_URL}/")"
echo "$root_html" | grep -q 'Pehla Ghanta' || { echo "verify.sh: FAIL - missing title"; exit 1; }
echo "$root_html" | grep -q 'data-testid="app-root"' || { echo "verify.sh: FAIL - missing app-root"; exit 1; }
echo "$root_html" | grep -q '/assets/' || { echo "verify.sh: FAIL - built bundle not served"; exit 1; }

health="$(curl -fsS "${BASE_URL}/api/health")"
echo "$health" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"ok"' || { echo "verify.sh: FAIL - bad health payload"; exit 1; }

extract="$(curl -fsS -X POST "${BASE_URL}/api/extract" \
  -H 'Content-Type: application/json' \
  -d '{"text":"Maine ₹2500 ka UPI payment kiya tha, UPI ref 412345678901"}')"
echo "$extract" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true' || { echo "verify.sh: FAIL - bad extract payload"; exit 1; }
echo "$extract" | grep -q '412345678901' || { echo "verify.sh: FAIL - extraction did not find the reference"; exit 1; }

compose="$(curl -fsS -X POST "${BASE_URL}/api/compose" \
  -H 'Content-Type: application/json' \
  -d '{"fields":{"amount":2500,"when":{"label":"40 minutes ago","at":null},"bank":"ICICI Bank","ref":"987654321098","scammer":"fraud007@ybl","scamType":"collect_request"},"lang":"en"}')"
echo "$compose" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true' || { echo "verify.sh: FAIL - bad compose payload"; exit 1; }
echo "$compose" | grep -q '1930' || { echo "verify.sh: FAIL - compose did not include the 1930 script"; exit 1; }

echo "verify.sh: PASS - root, health, extract, and compose all good"
