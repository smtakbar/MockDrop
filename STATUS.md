# MockDrop STATUS

Last updated: 2026-12-15. Phase 3: image for blinkit-bag-option received and saved. Second image (bill breakdown) held, no candidate for it.

## Phase plan
0. Plan: questions, decisions, data model (this file). DONE pending answers.
1. Skeleton: structure, schema, local dev, deploy config.
2. Idea intake: candidate list, owner picks numbers.
3. Concept creation with Gemini image pauses.
4. Product and concept pages, voting, abuse limits, share links.
5. Suggestion form, themes, "Most wanted" page, employee response link.
6. Disclaimer, flag button, takedown route, accessibility check, tests.
7. Pilot instrumentation (no personal data).

## Decisions (proposed, not yet confirmed)
- Hosting: Cloudflare Pages (static) + Pages Functions (Worker code in same repo) + D1. Free tier. One repo, one deploy.
- Frontend: plain HTML/CSS/JS, no build step, no framework. Mobile-first, semantic HTML, native <details>.
- Local dev: wrangler pages dev with local D1.
- Device identity: random ID in localStorage, hashed server-side with a salt. Rate limit by hashed IP + device. Limitation: clearing storage allows a re-vote. No accounts in v1.
- Analytics: own counters in D1 (daily totals only). No cookies, no IPs stored, no third-party scripts.
- Theme grouping: no paid API, so grouping is done by Claude Code in a session on owner request, then written to D1. It is NOT automatic.
- Idea seeding: Source 2 by chat paste (`Linkedin: [post text]`).

## Data model (proposed)
- product: id, slug, name, category ('quick-commerce'), created_at
- concept: id, product_id, title, description (2 lines), before_image_path, after_image_path, headline_estimate, estimate_assumptions, status (open | under_review | shipped | archived), theme_id (nullable), created_at
- theme: id, product_id, label, summary, created_at
- suggestion: id, product_id, what, why, theme_id (nullable), created_at (no name, no email, no IP)
- vote: id, target_type ('concept' | 'theme'), target_id, device_hash, value (+1 | -1), created_at; UNIQUE(target_type, target_id, device_hash)
- Added for brief requirements: flag (id, concept_id, reason, created_at), stat_daily (day, metric, concept_id nullable, count), rate_limit (key_hash, window_start, count)

## Answers received (2026-12-15)
- Build into an existing GitHub repo (name pending).
- Idea source: Source 2, by chat paste (`Linkedin: [post text]`, one post per message). Only 2-line summaries are stored, in gitignored inbox/candidates.md. No Apify, no LinkedIn scraping.
- Form queue note: "Suggestions are reviewed weekly and the most wanted are rendered into concepts."

## Phase 1 result
Exists: static pages (home, product, concept, submit, most-wanted, about) with shared nav, footer disclaimer, skip link and mobile-first CSS; D1 schema (migrations/0001_init.sql); seed of 3 products (0002); /api/products Pages Function; wrangler.toml; npm scripts; folders inbox/, prompts/, public/assets/concepts/, tests/.
Tested locally: migrations apply, /api/products returns 3 products, all 6 pages return 200 (wrangler pages dev). No em or en dashes in public/.
Not done: concept, vote, suggestion, flag APIs; real concept/submit/most-wanted content (Phases 4 to 6); automated tests (Phase 6); OG tags for share previews (Phase 4, needs a server-rendered concept route).
Not verified: remote deploy. wrangler.toml has a placeholder database_id. Cloudflare hosts were blocked from this workspace, so D1 create, remote migrations and Pages deploy must be run by the owner or via Cloudflare Git integration.
Note: Pages serves clean URLs (/about, not /about.html).

## Still open
- (resolved) Repo: smtakbar/MockDrop, confirmed by owner.
- Contact email: on hold by owner. Site shows 'Contact details will be added before launch.' Set contactEmail in public/js/config.js. Must be set before public launch.
- Stack: assumed confirmed (owner did not object).
- Owner: Cloudflare account created; Pages-to-GitHub connection and D1 creation pending.

## Verified / unverified
- Nothing built yet. No code, no tests.

## Phase 2 result
Owner sent 1 `Linkedin:` post. Logged as candidate #1 (Blinkit "Need a bag?" checkout option, count 1) in gitignored inbox/candidates.md. Owner chose to proceed with only 1 candidate (fewer than 5). No post text, names or links stored.

## Phase 3 status
- Concept blinkit-bag-option: Gemini prompt written to prompts/blinkit-bag-option.md. Waiting for image blinkit-bag-option (save to public/assets/concepts/blinkit-bag-option-before.png and -after.png, or one comparison image).
- Draft concept text is in gitignored inbox/draft-concept-blinkit-bag-option.md. It is not in D1 yet. The estimate is arithmetic only (no rupee or plastic figures) because no verified bag cost or weight is available.
- Blocker before public launch: contactEmail in public/js/config.js is unset.

## Phase 3 update
- blinkit-bag-option image saved: public/assets/concepts/blinkit-bag-option-comparison.png (1344x756, single Current vs Concept comparison, opens and verifies). Carries an "Unofficial concept" badge. Item prices in the image are generic placeholders, not real Blinkit prices.
- A second image (itemized bill summary, labelled for Swiggy Instamart) was received but NOT saved or used: it has no matching candidate, and it shows invented fee figures (handling, rain surge, "No Hidden Fees"). Waiting on owner decision.
