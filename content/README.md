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
