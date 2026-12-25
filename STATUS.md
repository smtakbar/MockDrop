# MockDrop STATUS

Last updated: 2026-12-21 (after the source pill work). Live at https://mockdrop-2y0.pages.dev/ (Cloudflare Pages, deploys from `main`). The project is built and running. This file describes the current state; older phase-by-phase history is summarised at the bottom.

## What exists
- Pages: home (companies), company page (concept cards), concept page (`/c/<slug>`), suggest form, Most wanted, About and disclaimer, admin review (`/admin`, token only), real 404 page.
- Companies: Blinkit, Flipkart, Swiggy Instamart, Zepto, BookMyShow, Ola, CRED, Tata Neu (list in `content/products.json`).
- Concepts (8, all status Open, in `content/concepts.json`): 1 blinkit-bag-option, 2 instamart-upfront-cart-breakdown, 3 zepto-opt-in-pass-selection, 4 flipkart-obd-pre-otp-checklist, 5 bookmyshow-all-inclusive-seat-pricing, 6 ola-instant-cancellation-waiver (owner supplied), 7 cred-due-date-payment-ledger, 8 tata-neu-upfront-recharge-convenience-fees (auto-discovered, then reworked by hand; both rest on few public sources).
- Voting on concepts and approved themes: one per device (loosely enforced), switch or remove allowed, rate limited (40 vote actions per 10 minutes per hashed network address, 20 per device).
- Sharing: LinkedIn and X links; `/c/<slug>` serves Open Graph tags.
- Suggestions: free-text company and description, spam trap, 5 per hour per network. Matching company goes to that company; any other company name is kept with no company link and shown nowhere publicly.
- Grouping: `POST /api/admin/cluster` (or the "Group new suggestions" button at `/admin`) makes DRAFT themes from ungrouped suggestions using keyword matching plus Workers AI embeddings (same-idea cutoff 0.75, measured on 6 pairs); a person approves each theme with a hand-written label and summary. Private keyword tags. Weekly GitHub Action exists but needs two repository secrets to run.
- Similar-concept hint on the form (in the browser, word overlap against concepts only).
- What-if calculator ("Try your own numbers") for concepts 2 to 6, plain arithmetic.
- Moderation: "Report a problem" control, admin flags list, takedown and restore (`/api/admin/takedown`).
- Counters: daily totals of visit, concept_view, vote, suggestion; no identifiers; Do Not Track and Global Privacy Control respected.
- Tests: `npm test` (34 tests: API, content checks, grouping, source pill); `npm run test:discover` (33 tests, pipeline); `node tests/a11y.mjs` (axe-core, 0 violations at last run).

## Decisions (owner)
- Any app can have concepts (scope widened 2026-12-17 from quick-commerce only).
- Concepts and companies live in `content/*.json`; adding one is an edit plus a push, no database step.
- Free tiers only. Workers AI is used for embeddings only; the Claude API is not used by the site.
- Contact email on hold: the site says "Contact details will be added before launch." The email goes in `public/js/config.js` (`contactEmail`); the "Work at [Company]? Send an official response" link reads the same setting and says "coming soon" while it is null.
- Images are made by the owner in Gemini from prompts and sent as files; Claude cannot generate images.
- Concept ideas come from the owner pasting a short feedback summary plus an image, one at a time (replaced the original LinkedIn-post flow).
- Logos: not used. Letter badges show beside company names. Real logos are trademarks and the workspace cannot fetch them; if the owner supplies files, set paths in `public/js/config.js` (`logos`) and change the About line "No company logos are used".

## Launch blockers and open items
1. (Done 2026-12-25) `contactEmail` is set in `public/js/config.js`, so /about shows the takedown contact and the company-response link is live.
2. Human accessibility pass (keyboard and screen reader) not done. Automated checks do not replace it.
3. Image problems that cannot be fixed in code (text baked into the pictures): Instamart (illustrative fees, "No Hidden Fees" badge); Zepto (re-rendered 2026-12-25 with neutral captions and matching totals); Flipkart (Current caption "Direct OTP exposure before inspection"); BookMyShow ("No hidden fees" on the button, some garbled seat labels); Ola (re-rendered 2026-12-25 with neutral captions). Recommended: regenerate with neutral captions and consistent numbers.
4. All estimate inputs were supplied by the owner and are unverified. The site labels them as MockDrop assumptions, not company data. None has a source.
5. Share previews on LinkedIn and X not checked on the live link (their post inspectors must be run by the owner).
6. Workers AI: the first real grouping run on live suggestions has not happened (needs the admin token and real suggestions). Check the engine named in the result: "keywords + Workers AI embeddings". Free daily allowance not checked; if exhausted, grouping falls back to keywords.
7. (Done) GitHub secrets `SITE_URL` and `ADMIN_TOKEN` are set and the weekly grouping run passed.
8. No real visitor suggestions or votes yet.
9. Auto-discover: Reddit feeds are blocked for GitHub runners (options not yet decided: official Reddit API with `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` secrets, a local run, or other sources). No Reddit-sourced concept, and so no Reddit pill, has been seen live yet.
10. Concept 8 (Tata Neu) rests on one article; the owner may want to reword or take it down. The "Rework this" command is verified only on its refusal path (merged PR), not yet on an open draft.
11. Concept 2 has a "5+ threads" pill taken from the owner's own brief (platforms unspecified). Concepts 1 and 3 to 6 have none; add real source details per concept if wanted.

## Known limits
- One vote per device is only loosely enforced (clearing browser storage allows a re-vote). Stated on the About page.
- Counters are approximate (bots, one visit per tab session).
- The product list can lag up to a minute after a deploy (edge cache).
- `product.category` has a leftover default of 'quick-commerce'. It is internal and never shown.
- Concept 1 and the auto-discovered concepts have no numeric what-if model (its estimate has no numbers).
- Feedback about companies not in `products.json` is stored but never shown or grouped.

## Operating notes
- It must stay a Cloudflare Pages project (not a Worker). Bindings come from `wrangler.toml`: D1 `DB` and Workers AI `AI` under both `[env.production]` and `[env.preview]`; any new binding goes in both. Secrets `VOTE_SALT` and `ADMIN_TOKEN` are in the Pages dashboard.
- Do not run `npm run db:remote` on the live database (created by console paste, so wrangler would re-run migration 0001).
- Table changes for new features are applied automatically by `functions/_schema.js` (theme.status, theme.tags).
- IDs: concept ids and slugs are permanent. Do not renumber.
- Stop leftover local dev servers before rerunning tests; a stale one can hold a deleted database.
- Cloudflare hosts are blocked from the Claude workspace, so deploys happen through the Git connection and live checks are done against the public site (hosts were allowed one at a time).

## Fixes 2026-12-22
- Grouping run: the product filter is now in the SQL query (a product-specific run can no longer miss suggestions because of the 500-row limit; the result says `limited: true` if the limit was hit). Engine is reported per product in `engines` plus an overall `engine` ("mixed" if they differ). One embedding request per product now also drives the attach-to-existing-theme step, so paraphrases attach to existing themes instead of creating duplicate drafts. Requests are batched 50 texts at a time.
- Most wanted: empty-theme copy now says drafts are made weekly and reviewed by a person; multi-underscore statuses format correctly.
- Suggest form: the "similar concept" box is cleared after a successful send. Similar hint: the 0.2 overlap threshold is checked before the same-company bonus.
- Tests: 26 pass. The product-filter test checks behaviour but cannot recreate the 500-row case locally.

## History (short)
- 2026-12-15: plan and skeleton (D1 schema, pages). Owner decisions recorded. LinkedIn-post intake started, then replaced by feedback-plus-image messages.
- 2026-12-15: Phases 4 to 7 built: concept pages, voting, abuse limits, OG share route, suggestion form, themes, Most wanted, flag and takedown, tests, accessibility check, counters. Owner created the D1 database and Pages project; site went live.
- 2026-12-16: free-text company and description form; letter-badge logo slots.
- 2026-12-17: concepts moved from the database to `content/concepts.json`; companies moved to `content/products.json`; scope opened to any app; concepts 3 to 6 added.
- 2026-12-21: grouping with review queue, similar-concept hint, what-if calculator; Workers AI enabled after testing on a preview deployment; real 404 page; docs refreshed.

## Auto-discover pipeline (added 2026-12-21)
- `.github/workflows/auto-discover-mocks.yml`: Sundays 04:00 UTC and manual run (`max_concepts` 1 to 3). Reads public Reddit feeds, asks Gemini (secret `GEMINI_API_KEY`, free tier) for ideas, picks non-duplicate concepts, checks the INR math in code, draws the comparison PNG with Playwright (no image model), opens a DRAFT pull request. Never pushes to main.
- Needs once: Settings > Actions > General > "Allow GitHub Actions to create and approve pull requests".
- Prompts: `scripts/prompts/chat-{a-research,b-architect,c-spec}.md`. Template: `scripts/templates/comparison-frame.html`. Logic and validators: `scripts/lib/`. Tests: `npm run test:discover`. Local trial without keys: `npm run mock:discover:fixture`; with a key: `GEMINI_API_KEY=... npm run mock:discover:dry-run`.
- Unverified: a real run against live Reddit and Gemini has not happened yet. Reddit sometimes blocks GitHub-hosted runners; the run then stops with a clear message and no PR.

### PR commands on auto-discovered drafts (added 2026-12-21)
Comment on a draft PR from branch `auto/discover-mocks-*` (owner, members and collaborators only):
- `Rework this` rebuilds that PR's concept(s) in place (same branch, same PR) with the newest rules, redraws the image and rewrites the PR description. `Rework this: <note>` passes the note to Gemini as feedback. If the new version fails the checks, the PR is left unchanged and a comment says why.
- `Rerun` starts a new discovery run (a new PR) told to avoid this PR's concepts. The old PR stays open.
Workflow: `.github/workflows/pr-commands.yml`. Each draft stores its full data in `content/discovery/<slug>.json` so a rework starts from the same design. Older drafts without it are rebuilt from `concepts.json`.

### Source pill (added 2026-12-21)
Cards, concept pages and `/most-wanted` show a small tinted pill from `source_signal` ("Web · 3+ articles" today; "Reddit · 25 upvotes" when a real score exists). It is display only and never mixed into votes; with no votes yet the vote buttons are drawn quieter. Concepts 7 and 8 carry it (counts from their recorded source summaries). Concept 2 (Instamart) shows "Web · 5+ threads" from the owner's own brief (platforms unspecified, no score). Concepts 1, 3 to 6 have none, since no count is on record. The trailing "(Estimate)" is hidden on cards because the "Estimate" tag already sits beside it. Tests: `tests/source.test.mjs` (in `npm test`).

### LinkedIn readiness (2026-12-25)
- Homepage has Open Graph and Twitter tags; the card image is `public/assets/og-home.png` (1200x630, drawn from `scripts/templates/og-home.html`, no logos).
- Zepto and Ola comparison images were redrawn with the Playwright renderer from `scripts/specs/<slug>.json` (`node scripts/render-spec.mjs <slug>`), which runs the same math and wording checks as the pipeline. Zepto: Current 163 + 25 delivery + 19 pass = 207, Concept 163 + 25 = 188. Ola: fee 50, waived to 0. Zepto concept wording no longer says "Confirmshaming", "guilt" or "manipulative".
- Blinkit was checked and left alone: its Current image already shows Toned Milk 68, Bananas 48, Bread 45 = 161, plus 25 delivery = 186, same as the Concept.
