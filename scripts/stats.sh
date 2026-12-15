#!/usr/bin/env bash
# Usage: SITE=https://mockdrop-2y0.pages.dev ADMIN_TOKEN=... scripts/stats.sh [days]
set -euo pipefail
curl -s -H "Authorization: Bearer ${ADMIN_TOKEN:?set ADMIN_TOKEN}" "${SITE:?set SITE}/api/admin/stats?days=${1:-14}"
