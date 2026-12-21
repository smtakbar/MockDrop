# Suggestion themes

Themes are groups of similar suggestions. They are built automatically but published only after a person approves them.

## Normal flow (no console, no SQL)
1. Visitors send suggestions on /submit.
2. Open `/admin`, enter the `ADMIN_TOKEN`, and press **Group new suggestions**. (A weekly GitHub Action does the same if the secrets `SITE_URL` and `ADMIN_TOKEN` are set; see `.github/workflows/weekly-grouping.yml`.)
3. Each draft theme lists its suggestions and private tags. Write a fresh public label (3 to 80 characters) and one-line summary (10 to 200), then **Approve and publish**, or **Reject (ungroup)**.
4. Approved themes appear on /most-wanted. Raw suggestion text is never shown publicly.

How grouping works: keyword matching (TF-IDF) plus meaning matching from Cloudflare Workers AI embeddings (`functions/_cluster.js`). If the AI call fails or runs out of free allowance, it falls back to keywords. The result of a run reports the engine per company (`engines`) and overall (`engine`), and `limited: true` if more than 500 suggestions were waiting (run it again).

## Fallback by hand
`scripts/export-suggestions.sh remote` lists ungrouped suggestions. A theme can also be written as SQL and run with `npx wrangler d1 execute mockdrop --remote --file themes/<date>.sql`; set `status = 'approved'` on the theme row, otherwise it stays a draft.
