# MockDrop STATUS

Last updated: 2026-12-15. Current phase: 0 (Plan). Waiting for owner answers.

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
- Idea seeding: Source 2 (inbox/linkedin.md) recommended. See open questions.

## Data model (proposed)
- product: id, slug, name, category ('quick-commerce'), created_at
- concept: id, product_id, title, description (2 lines), before_image_path, after_image_path, headline_estimate, estimate_assumptions, status (open | under_review | shipped | archived), theme_id (nullable), created_at
- theme: id, product_id, label, summary, created_at
- suggestion: id, product_id, what, why, theme_id (nullable), created_at (no name, no email, no IP)
- vote: id, target_type ('concept' | 'theme'), target_id, device_hash, value (+1 | -1), created_at; UNIQUE(target_type, target_id, device_hash)
- Added for brief requirements: flag (id, concept_id, reason, created_at), stat_daily (day, metric, concept_id nullable, count), rate_limit (key_hash, window_start, count)

## Answers received (2026-12-15)
- Build into an existing GitHub repo (name pending).
- Idea source: Source 2 (owner pastes into inbox/linkedin.md). No Apify, no LinkedIn scraping.
- Form queue note: "Suggestions are reviewed weekly and the most wanted are rendered into concepts."

## Still open
- (resolved) Repo: smtakbar/MockDrop, confirmed by owner.
- Contact email for takedowns and company response link (skipped; placeholder until given).
- Confirm stack above (assumed confirmed unless owner objects).

## Verified / unverified
- Nothing built yet. No code, no tests.
