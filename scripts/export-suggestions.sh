#!/usr/bin/env bash
# Print suggestions not yet grouped into a theme, for the weekly grouping pass.
# Usage: scripts/export-suggestions.sh local|remote
set -euo pipefail
MODE="${1:-local}"
npx wrangler d1 execute mockdrop "--$MODE" --json --command \
 "SELECT s.id, p.slug AS product, s.company_name, s.what, s.why, s.created_at FROM suggestion s LEFT JOIN product p ON p.id=s.product_id WHERE s.theme_id IS NULL ORDER BY p.slug, s.id"
