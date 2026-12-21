# Concepts and companies live here

`concepts.json` and `products.json` are the source of truth for what the site shows. To add a concept or a company, edit these files and push to `main`. No database step is needed.

## products.json
`{ "slug": "blinkit", "name": "Blinkit" }`. The slug is lowercase with dashes and never changes.

## concepts.json
- `id`: next unused whole number. Never reused, never changed. Votes and reports are linked to it.
- `slug`: lowercase, dashes, never changes. It is the address: `/c/<slug>`.
- `product`: a slug from `products.json`.
- `title`, `description` (about 2 sentences describing what the concept does, not what a company currently does).
- `image`: path under `/assets/concepts/` (a PNG of Current vs Concept side by side, with an "Unofficial concept" badge and no real logos).
- `headline_estimate`: text shown after the "Estimate" tag, for example "Prevents about 180,000 accidental pass enrollments per month".
- `assumptions`: list of lines shown in the "Assumptions behind this estimate" block. Include the calculation, and say the inputs are MockDrop's assumptions, not company data.
- `status`: `open`, `under_review`, `shipped` or `archived`.
- `model` (optional): powers the "Try your own numbers" boxes. `{ "result_label": "...", "base_result": 180000, "inputs": [ { "label": "...", "kind": "count" | "percent", "value": 15000000 } ] }`. The result is the product of the inputs (percent inputs divided by 100). `base_result` must equal that product and appear in the headline; a test checks this.

## Checks
Run `npm test` before pushing. If anything is wrong the deploy should not go out.

## Taking a concept down quickly
Use the admin takedown route (see the main README). It needs no deploy.

## Auto-discovered concepts (optional fields)
Concepts opened by the weekly "Auto-discover mocks" workflow may also carry `category` and `source_summary` (subreddit and thread counts only, no usernames). Products may carry `badge`: `{ "text": "ZP", "bg": "#1D4ED8", "fg": "#FFFFFF" }` (1 or 2 capitals, contrast at least 4.5). Without a badge the site picks a colour from a fixed palette by slug. Notes for each generated concept are in `content/discovery/<slug>.md`. See `scripts/discover-mocks.mjs`.

## source_signal (optional, display only)
`{ "source": "reddit", "label": "Reddit", "source_score": 25, "thread_count": 4, "captured_at": "2026-12-21" }`. Shown as a small pill such as "Reddit · 25 upvotes" or "Web · 3+ articles" on cards, concept pages and `/most-wanted`. It says where the complaint was seen. It is never added to MockDrop's own votes, and the pill is hidden when the field is absent.
- `source_score` is set only when the source really reported a number (Reddit's JSON feed gives a score, the Atom and news feeds do not). Otherwise `null`. Never estimate it.
- `thread_count` is how many distinct public threads or articles were found. It is shown as "N+" because the search is a sample.
- Known `source` values: `reddit`, `web`, `news`, `x`, `playstore`. Any other value shows a neutral slate pill using `label`. Add a tint in `public/css/style.css` (`.src-*`) and `public/js/source.js` (`CONFIG`).
- Only add it for concepts whose source is on record. Concepts supplied by the owner without a recorded count have no pill.
