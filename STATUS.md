# MockDrop STATUS

Last updated: 2026-12-15. All 7 phases built. Live at https://mockdrop-2y0.pages.dev/ (Cloudflare Pages, auto-deploys from main). Remaining before public launch: contactEmail, human accessibility pass, real suggestions and themes.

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

## Intake change (owner, 2026-12-15)
The owner now sends a short feedback summary plus an image per message, one at a time, instead of raw LinkedIn posts. Feedback comes from LinkedIn, Reddit, X and similar. Each message with summary and image becomes a concept directly: no candidate list, no waiting. The "5+ threads" popularity claim in the owner's note is not verified by me and is not shown on the site.

## Phase 4 result
Exists:
- migrations/0003_seed_concepts.sql: 2 concepts (blinkit-bag-option, instamart-upfront-cart-breakdown), status Open. Images are single comparison images stored in after_image_path (before_image_path NULL), so there is no Current/Concept toggle yet, only the side-by-side image.
- API: GET /api/concepts?product=slug (ranked by net votes), GET /api/concept/:slug, POST /api/vote.
- Voting: one row per (concept, device), switch or remove allowed. Device id is a random id in localStorage, hashed server-side with a salt. Rate limits per 10 minutes: 40 vote actions per hashed IP, 20 per device. Returns 429 beyond that.
- Pages: product page lists concept cards; /c/:slug is a server-rendered Pages Function that injects Open Graph and Twitter card tags (title, estimate, image, canonical URL) into the concept page, 404 for unknown slugs.
- Cards: status badge, "Estimate" tag, headline, native details block with assumptions, vote buttons (aria-pressed), LinkedIn and X share links, unofficial label under the image.
Tested locally (wrangler pages dev): votes insert, flip, remove; duplicates do not double count; bad input returns 400/404; rate limit returned 429; OG tags present in /c/ response; all pages 200; in a headless browser the upvote click updates the count with no console errors; no em or en dashes.
Vote limitation: one vote per concept per device is only loosely enforced. Clearing browser storage creates a new device id and allows a re-vote, and the IP limit is only a speed brake. This must also be stated on the About page (Phase 6 check).
Share limitation: LinkedIn share only takes a URL, so its preview text comes from the OG tags. X gets the pre-filled text and URL. Real previews are unverified until deployed; crawlers cannot reach localhost.
Estimate caveat: the Instamart estimate (20M transitions, 12% drop-off, 10% recovery) uses assumptions supplied by the owner. They are shown as assumptions, labelled as not company data and unverified. The image shows illustrative fee amounts and a "No Hidden Fees" badge, which the page says are not real Instamart charges.
Not done / unverified: remote deploy; VOTE_SALT secret must be set in Cloudflare Pages (a dev fallback salt is used otherwise); concept_view counting (Phase 7); flag button and takedown (Phase 6); the Instamart image text was not regenerated.

## Phase 5 result
Exists:
- /submit: form (product, what, why, 10 to 500 chars each), honeypot field, exact queue note ("Suggestions are reviewed weekly and the most wanted are rendered into concepts."), warning not to include personal details. POST /api/suggest stores only product, what, why. Limit 5 per hour per hashed IP. Bots filling the honeypot get a fake success and nothing is stored.
- Themes: manual weekly grouping, documented in themes/README.md. scripts/export-suggestions.sh (npm run suggestions:export) lists ungrouped suggestions; grouping is written as a dated SQL file in themes/ and run with wrangler d1 execute. Not automatic. No themes exist yet because no real suggestions exist yet.
- Theme votes: POST /api/vote now also accepts { theme: id }. Same limits and same loose one-vote-per-device rule.
- GET /api/most-wanted?product=slug: public, no sign-in. Concepts ranked by net votes with new upvotes in the last 7 days, themes ranked by suggestions plus votes, count of suggestions waiting to be grouped. Raw suggestion text is never returned.
- /most-wanted page: per product sections with concepts, themes (votable) and the employee link "Work at [Company]? Send an official response or status update". The link reads contactEmail from public/js/config.js and shows "coming soon" while it is null. Same link is on product pages.
- About page now states: votes are loosely enforced (clearing storage allows a re-vote), theme grouping is manual and weekly, and hashed short-lived network and device codes are kept for abuse limits.
Tested locally: valid suggestion stored; too short, unknown product rejected; honeypot stored nothing; theme vote works and unknown theme returns error; most-wanted JSON correct; in a headless browser the form submitted, the report rendered for all 3 products, theme upvote worked, no console errors; no em or en dashes.
Not done / unverified: remote deploy; the "this week" vote count uses the original vote time, so a flipped vote keeps its old date; test votes exist only in the local database (.wrangler, gitignored); contactEmail is still null (launch blocker).
Correction: Phase 1 About text said no IP addresses are stored. The rate limiter stores salted hashes of IPs for a few minutes; the About text now says so.

## Phase 6 result
Exists:
- Disclaimer: footer on every page; "Unofficial concept. Not affiliated with or endorsed by [company]." caption under every concept image on cards and detail pages, plus the badge drawn inside each image; About page has the full disclaimer, estimate, vote, theme and report notes.
- Flag: "Report a problem" control on every concept, POST /api/flag, fixed reasons only, one flag per device per concept, 5 per hour per network. Table flag gained device_hash (migration 0004).
- Takedown: concept.hidden column (migration 0004). POST /api/admin/takedown { slug, hidden } and GET /api/admin/flags, both need header Authorization: Bearer <ADMIN_TOKEN>. If the ADMIN_TOKEN secret is not set the admin routes return 503 (disabled). Hidden concepts disappear from lists, the concept page, /c/ share route (404), most-wanted and voting; data is kept; takedown is reversible with hidden:false. Flags are not auto-actioned: the owner reviews them.
- Tests: npm test starts a local server and runs 9 API tests (pages, concept data, vote lifecycle, rate limit 429, suggestions and honeypot, most-wanted privacy, OG tags, flags, admin auth and takedown). All 9 pass.
- Accessibility: npm run test:a11y runs axe-core (WCAG 2 A/AA, 2.1 AA, best practice) on 7 pages at 360px and 1280px: 0 violations, no horizontal scroll. Semantic landmarks, skip link, labelled form fields, aria-pressed votes, visible focus, 44px targets, reduced-motion respected.
Not verified: automated checks do not replace a screen reader or keyboard pass by a person; colour contrast of images is not checked; remote deploy; the owner must set secrets ADMIN_TOKEN and VOTE_SALT in Cloudflare Pages (Settings > Variables and Secrets) before launch; contactEmail still null (launch blocker); no public takedown contact until then.
Deploy status: nothing is deployed, so there is no live site link yet. Cloudflare hosts are blocked from this workspace.

## Deploy result (owner, 2026-12-15)
Owner created D1 database mockdrop (id in wrangler.toml), loaded tables from scripts/setup-all.sql (check: 3 products, 2 concepts, hidden and device_hash columns present), created a Cloudflare Pages project connected to smtakbar/MockDrop (branch main, no build command, output dir public) and set secrets VOTE_SALT and ADMIN_TOKEN.
Live site: https://mockdrop-2y0.pages.dev/
Verified on the live site: all pages 200, /api/products and /api/concepts return data, OG tags on /c/<slug>, images load, a vote saved and was removed, /api/admin/flags returns 401 without the token (503 before secrets were set).
Gotcha for future: the project must stay a Pages project (a Worker project runs `wrangler deploy` and fails). Pages reads bindings from wrangler.toml, so the database_id must stay in that file.

## Phase 7 result
Exists:
- Counters in stat_daily (day, metric, concept_id, count): visit, concept_view, vote, suggestion. No cookies, no IDs, no IPs, nothing per person.
- public/js/stats.js on every page: one visit per tab session, one concept view per concept per tab session (sessionStorage only, nothing sent to identify). Skipped when Do Not Track or Global Privacy Control is on. POST /api/event, limited to 120 per 10 minutes per hashed IP.
- Votes (up or down, not removals) and suggestions are counted server-side in /api/vote and /api/suggest. Theme votes are counted under concept_id 0.
- GET /api/admin/stats?days=14 (Bearer ADMIN_TOKEN) and scripts/stats.sh. Without the script, run in the D1 Console: SELECT day, metric, concept_id, count FROM stat_daily ORDER BY day DESC;
- About page has a "Pilot counters" section.
Tested locally: 10 API tests pass including counters (events counted, bad input rejected, removals not counted, no identifiers in stats); browser: no cookies set, DNT browser sent 0 events; axe-core 0 violations on 7 pages at 2 widths; no em or en dashes.
Limits: counts are approximate (bots and shared tabs; reloads in the same tab are not counted again). Visits are tab sessions, not unique people.

## Launch blockers and open items
- contactEmail in public/js/config.js is null: no public takedown contact and the "Work at [Company]?" link shows "coming soon".
- Human accessibility pass (keyboard, screen reader) not done.
- Instamart image shows illustrative fees and a "No Hidden Fees" badge; its estimate inputs are owner-supplied assumptions, unverified.
- Share previews on LinkedIn and X not yet checked on the live link (their post inspectors need to be run by the owner).
- Concepts use one comparison image, so there is no Current/Concept toggle.
- No real suggestions or themes yet.

## Change 2026-12-16: free-text feedback and logo slots (code ready, NOT yet on main)
- /submit now has a free-text company name (with a datalist of Blinkit, Zepto, Swiggy Instamart) and one description box (20 to 1000 chars). POST /api/suggest takes { company, description, website }. A name matching a supported product (or "instamart") is linked to it; any other name is kept with the typed text and no product, for the weekly review. Concept mocks and the Most wanted report still cover only the 3 products, so feedback about other companies appears nowhere public.
- Migration 0005 rebuilds the suggestion table (product_id optional, company_name added, why defaults to ''). scripts/migrate-0005.sql is the comment-free copy for the D1 Console. It must be run on the live database BEFORE the new code reaches main, or the live suggestion form will error.
- Logos: public/js/logo.js shows a badge beside company names on home, product, concept cards and Most wanted. Real logos are not included: they are trademarks, and this workspace cannot fetch them. Until the owner supplies files and sets paths in public/js/config.js (logos), a neutral letter badge shows. When real logos are added, the About page line "No company logos are used" must be changed, and the owner should accept the trademark and implied-endorsement risk (the disclaimer stays beside every concept).
Tested locally: 10 API tests pass (new suggestion tests incl. matching, alias, unmatched, validation), browser form flows for matched and unmatched companies, badges on home, product and card, axe-core 0 violations, no em or en dashes.

## Concept 3 added 2026-12-16: zepto-opt-in-pass-selection
- (Superseded by the content move below: migration 0006 was removed and the concept now lives in content/concepts.json.) Image public/assets/concepts/zepto-opt-in-pass-selection-comparison.png. 
- Arithmetic checked: 15,000,000 x 3% x 40% = 180,000. Inputs are owner-supplied assumptions, shown as unverified and not company data.
- Wording changed from the owner's draft: the description no longer states that Zepto itself uses pre-checked or guilt-based pop-ups, and drops the "regulatory compliance risks" claim (unsupported). The assumptions say the Current screen is a generic illustration, not Zepto's real screen.
- Image issues (baked into the image, not fixable in code): the Current side is captioned "Pre-checked & manipulative modal" under the Zepto name, the badge text on the Current side is garbled, and numbers are inconsistent (Rs 331 vs Rs 312, subtotal Rs 63 vs Rs 312). Recommend regenerating with a corrected Gemini prompt.

## Change 2026-12-17: concepts moved out of the database into content/concepts.json
Why: adding a concept needed a manual paste in the Cloudflare D1 Console each time. Now a new concept is one edit to content/concepts.json plus a normal push to main; Cloudflare Pages deploys it. No console step.
How it works:
- content/concepts.json is the source of truth (id, slug, product, title, description, image, headline_estimate, assumptions list, status). The functions bundle it at deploy time. See content/README.md.
- Votes, reports, takedown state and counters stay in D1 and are keyed by the numeric concept id from the JSON. Existing live votes carry over because ids 1 and 2 are unchanged (concept 3 is Zepto). Ids must never be reused or changed; tests/content.test.mjs enforces unique ids and slugs, valid product and status, images that exist, no em or en dashes, and the three original ids.
- Reports (flag) and takedown need a row in the concept table for the foreign key; the code creates a small row automatically the first time (ensureConcept). Takedown (hidden) is still instant and needs no deploy.
- Removed migrations/0006 and scripts/migrate-0006.sql. Do NOT run migrate-0006 any more. If it was already run on the live database it does no harm.
- One-time console step needed: none. No schema change.
Tested locally: 13 tests pass (3 new content checks). A temporary new concept (id 4) with no database row could be voted on, reported (foreign key OK), taken down and restored; the Zepto concept (id 3) with no database row could be reported; stats map ids to slugs. The temporary concept was removed.
Still in the database (not moved): products (3 supported companies), themes, suggestions. Adding a fourth company still needs a database insert; that is out of MVP scope.
Not verified: live deploy of this change (checked after push, see next entry if added).

## Change 2026-12-17: scope widened to any app; products also move to content/products.json
Owner decision: MockDrop is for any app that needs improvement from user feedback, not only quick-commerce. The "one category only" MVP limit is lifted. Site text no longer says quick-commerce, and the footer disclaimer now says "any company named on this site".
- content/products.json lists companies (blinkit, flipkart, swiggy-instamart, zepto). Home, product pages, the suggestion form and Most wanted read from it. To add a company: add it there, then add its concepts to content/concepts.json, push. No database step. Product rows in D1 (needed for themes, suggestions, reports) are created automatically on first use (ensureProduct).
- Added concept 4: flipkart-obd-pre-otp-checklist (image public/assets/concepts/flipkart-obd-pre-otp-checklist-comparison.png). Arithmetic checked: 12,000,000 x 2% x 50% = 120,000. Inputs are owner-supplied assumptions, shown as unverified. The Current screen is a generic "ShopFast" illustration; its baked-in caption "Direct OTP exposure before inspection" cannot be edited in code and reads as a claim about how an app behaves, so a cleaner image is recommended.
- Suggestions for a company not in products.json are still stored with the typed name and no product (kept for the weekly review). Ungrouped suggestions are not shown on any public page.
- Tests: 15 pass (new: products.json checks, a company that exists only in the JSON files works for vote, report, suggestion, most-wanted and concept list with no database row beforehand). Browser: home shows 4 companies, Flipkart page and card render, datalist has 4 names, axe-core 0 violations, no console errors.
- Leftover: the product table column category still has default 'quick-commerce' (internal only, never shown).

## Concept 5 added 2026-12-17: bookmyshow-all-inclusive-seat-pricing (new company BookMyShow)
Added via content/products.json and content/concepts.json, no database step. Arithmetic checked: 14,000,000 x 10% x 25% = 350,000. Headline reworded from "abandoned seat-selection sessions" to "abandoned bookings" to match the assumption (drop-off at checkout). Description no longer calls the current app "drip pricing". Inputs are owner-supplied assumptions, shown as unverified. Image notes: the Concept button says "No hidden fees" (a claim baked into the image) and some seat labels are garbled; Current screen is a generic "CinemaTickets" illustration.

## Concept 6 added 2026-12-17: ola-instant-cancellation-waiver (new company Ola)
Added via content files, no database step. Arithmetic checked: 15,000,000 x 2% x 50% = 150,000. Description reworded: it no longer says Ola traps wallet credit or charges unfair penalties (unverifiable claims). Headline says "disputed cancellation fees". Inputs are owner-supplied assumptions, shown as unverified. Image notes: the Current side is captioned "Unfair penalty & trapped wallet credit" and says refunds go to "RideWallet only", which reads as a claim about how a ride app behaves; a regenerated image with neutral captions is recommended. Current screen is a generic "QuickRide" illustration.

## Change 2026-12-21: AI-assisted features (built to run free and private)
Built: (1) grouping of suggestions into draft themes, (2) "similar concept" hint on /submit, (3) what-if calculator on concept pages.
- Grouping: POST /api/admin/cluster (Bearer ADMIN_TOKEN) groups ungrouped suggestions with keyword TF-IDF matching (functions/_cluster.js), attaches near-duplicates to existing themes, and creates DRAFT themes with a keyword draft label and private tags (hidden-fees, confirmshaming, forced-action, subscription-trap, false-urgency, checkout-friction, delivery, refund-support, privacy; keyword rules, not findings about any company). Drafts are invisible and unvotable until a person approves them at /admin (token page, noindex) with a label and summary written by that person. Reject ungroups the suggestions. Public Most wanted shows approved themes only; raw suggestion text is never public.
- Schema: theme.status and theme.tags are added automatically on first use (functions/_schema.js, idempotent). No console step. If a future wrangler migration adds the same columns it would conflict; do not.
- Optional weekly run: .github/workflows/weekly-grouping.yml (needs repository secrets SITE_URL and ADMIN_TOKEN). Owner can also press "Group new suggestions" on /admin. If the push of the workflow file is refused, add it through the GitHub web UI.
- Workers AI embeddings are CODED BUT OFF. Adding [ai] binding = "AI" to wrangler.toml stops local dev and all tests from starting in this workspace (it needs a Cloudflare login), and I cannot test the model here. The code uses embeddings only if env.AI exists and falls back to keywords on any failure; a unit test covers this with a fake AI. Thresholds for embeddings (0.80) are uncalibrated. Enabling it needs a deliberate step and a check on the live site. About page says suggestion text is NOT sent to any AI company; update it if AI is switched on.
- Similar-concept hint: runs in the browser on /submit against the public concept list (word overlap), nothing sent until submit. It compares with concepts only (suggestions are not public).
- What-if: concepts.json has model {result_label, base_result, inputs[{label, kind count|percent, value}]} for concepts 2 to 6; the base result must equal the headline number (tested). Result sentences are computed, not generated. Concept 1 has no numeric model.
- Not built: screenshot upload, a dark-pattern label shown publicly (tags are private by design), any AI-written text on public pages.
Tests: 22 pass, repeated runs stable (unit tests for grouping incl. fake AI, API flow draft to approve to attach, model checks). Browser: what-if recalculates and validates, similar hint shows for a matching idea and stays empty for an unrelated one, admin page loads drafts and rejects a wrong token, axe-core 0 violations on 8 pages. Note: leftover local dev servers can hold a deleted database; stop them before re-running tests.

## Change 2026-12-21 (later): Workers AI embeddings ENABLED
- wrangler.toml now has [env.production] and [env.preview] sections that repeat the D1 binding and add [ai] binding "AI". The top level (used by local dev and npm test) has no AI binding because it would need a Cloudflare login. Because bindings are not inherited, any new binding must be added to BOTH env sections.
- Tested on the branch preview deployment first: AI binding works (bge-small-en-v1.5, 384 dimensions) and the database binding works under env.preview. Calibration with real output: paraphrase pairs 0.784, 0.812, 0.921; different pairs 0.385, 0.604, 0.688. SAME_EMBED set to 0.75 (only 6 pairs measured; reviewer approval remains the safety net).
- Not tested end to end with the real model: POST /api/admin/cluster on live data (needs the admin token). The embedding call itself is the same function that the self-test exercised.
- About page now states that suggestion text is processed by Cloudflare Workers AI when grouping runs, and not sent to any other AI company.
- Workers AI free allowance: owner should check the current daily limit in the Cloudflare dashboard (Workers AI usage). If it runs out, the call fails and grouping silently falls back to keywords.
- The temporary /api/ai-selftest calibration endpoint was used on preview and production (both worked) and then removed.
- Added public/404.html: unknown addresses used to return the home page with status 200 (Pages single-page fallback); they now return a real 404 page.
