#!/usr/bin/env bash
# Starts a local dev server on a local D1, runs the API tests, stops the server. Needs no Cloudflare login.
set -euo pipefail
export WRANGLER_SEND_METRICS=false
export ADMIN_TOKEN="${ADMIN_TOKEN:-local-test-token}"
npx wrangler d1 migrations apply mockdrop --local >/dev/null
npx wrangler pages dev public --port 8788 --binding ADMIN_TOKEN="$ADMIN_TOKEN" >/tmp/mockdrop-dev.log 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null || true' EXIT
for i in $(seq 1 40); do curl -s -o /dev/null localhost:8788/api/products && break; sleep 1; done
node --test tests/content.test.mjs tests/cluster.test.mjs tests/api.test.mjs tests/source.test.mjs
