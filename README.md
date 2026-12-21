# MockDrop

Unofficial visual concepts for apps, based on user feedback. Visitors browse a company's concepts (a "Current vs Concept" picture, a short description, an estimate with its assumptions), vote on them, share them, and suggest their own ideas. The most wanted ideas are visible to anyone at a "Most wanted" page, with no sign-in.

Live site: https://mockdrop-2y0.pages.dev/

> Unofficial concept. Not affiliated with or endorsed by any company shown. No company made, reviewed or approved any concept here.

## Rules this project keeps
- Free tiers only. No paid APIs, no paid hosting.
- No fabricated data. Every impact figure is labelled "Estimate" and sits next to its assumptions in an expandable block. Inputs are assumptions chosen by MockDrop, not company data. No made-up votes, users or quotes.
- Every concept image and page says it is unofficial. Concept text describes what the concept does and does not claim how any company's current app behaves.
- No em dashes or en dashes in anything users read (checked by tests).
- No accounts, no cookies, no third-party scripts, no personal data. See "Privacy" below.

## How it is built
Plain HTML, CSS and JavaScript in `public/`, no build step. Server code is Cloudflare Pages Functions in `functions/`. Data is a Cloudflare D1 database. Hosting is Cloudflare Pages, which deploys automatically when `main` is pushed.

| Where | What |
|---|---|
| `content/concepts.json` | Every concept: id, slug, company, title, description, image, estimate, assumptions, status, optional what-if model and optional `source_signal`. The source of truth. |
| `content/products.json` | The companies. |
| `public/` | Pages (`index`, `product`, `concept`, `submit`, `most-wanted`, `about`, `admin`, `404`), `css/`, `js/`, `assets/concepts/` (images). |
| `functions/api/` | `concepts`, `concept/:slug`, `vote`, `flag`, `suggest`, `most-wanted`, `products`, `event`, and `admin/` (`cluster`, `themes`, `flags`, `takedown`, `stats`). |
| `functions/c/[slug].js` | Server-rendered concept page that adds Open Graph tags so LinkedIn and X show a preview when a link is shared. |
| `functions/_lib.js`, `_cluster.js`, `_schema.js`, `_source.js` | Shared helpers, suggestion grouping, automatic schema upgrades, source pill cleaning. |
| `scripts/` | The weekly auto-discover pipeline (`discover-mocks.mjs`, `lib/`, `prompts/`, `templates/`, `fixtures/`, `pr-command.mjs`). |
| `.github/workflows/` | `weekly-grouping.yml`, `auto-discover-mocks.yml`, `pr-commands.yml`. |
| `migrations/`, `scripts/setup-all.sql` | Database tables. `setup-all.sql` is every migration in one file for a brand-new database. |
| `tests/` | API tests, content checks, grouping unit tests, source pill tests, discovery pipeline tests, accessibility check. |
| `themes/README.md` | How suggestion grouping and review works. |
| `STATUS.md` | Current state, decisions, open items and launch blockers. |

D1 holds only visitor data: votes, flags, suggestions, themes, daily counters, rate limits and hidden state. Votes and flags point at a concept by its permanent numeric `id` from `content/concepts.json`.

## Add a concept (no database step)
1. Save the image as a PNG in `public/assets/concepts/<slug>-comparison.png` (one side-by-side "Current" and "Concept" picture with an "Unofficial concept" badge, no real logos).
2. If the company is new, add `{ "slug": "...", "name": "..." }` to `content/products.json`.
3. Add the concept to the end of `content/concepts.json`, with the next unused `id` (never reuse or change an id or slug). Fields are described in `content/README.md`.
4. Run `npm test`. It checks ids, slugs, companies, statuses, images, dashes, and that the what-if numbers match the headline.
5. Push to `main`. Cloudflare deploys in about a minute.

## Suggestions and themes
Visitors send a company name and a description on `/submit`. A similar existing concept is suggested in the browser while they type. Suggestions are grouped into draft themes (keyword matching plus Cloudflare Workers AI embeddings), and nothing is public until a person approves a theme at `/admin`. Details in `themes/README.md`.

## Auto-discovered concepts
A weekly GitHub Action (`auto-discover-mocks.yml`, Sundays 04:00 UTC, or run by hand with `max_concepts` 1 to 3) reads public complaint sources, asks Gemini (free tier, secret `GEMINI_API_KEY`) for ideas, checks the INR math in code, draws the comparison picture with Playwright, and opens a **Draft pull request**. It never pushes to `main`. A person reviews and merges.
- Comment `Rework this` (or `Rework this: <note>`) on an open draft PR to rebuild it in place. Comment `Rerun` to start a new run that avoids that PR's concepts. Only the owner, members and collaborators can do this (`pr-commands.yml`).
- Needs once: Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests".
- Reddit feeds are often blocked for GitHub runners, so the pipeline falls back to Google News RSS and, if too little is found, grounded Gemini discovery.
- Every generated concept is a draft to check by hand. The rules above still apply: unofficial label, estimates labelled with assumptions, no invented numbers.
- Local trial: `npm run mock:discover:fixture` (no keys) or `GEMINI_API_KEY=... npm run mock:discover:dry-run`. Tests: `npm run test:discover`.

## Source pill
Cards, concept pages and Most wanted can show a small pill such as "Reddit · 25 upvotes" or "Web · 3+ articles", from the optional `source_signal` field. It says where the complaint was seen. It is display only and is never added to MockDrop's votes. It is hidden when a concept has no recorded source. See `content/README.md`.

## Moderation
Every concept has a "Report a problem" control. Reports (fixed reasons, one per device per concept) are listed at `GET /api/admin/flags`. To take a concept down: `POST /api/admin/takedown` with `{ "slug": "...", "hidden": true }` and the header `Authorization: Bearer <ADMIN_TOKEN>`. It disappears from every page, API and share link immediately, and `hidden: false` brings it back. Without the `ADMIN_TOKEN` secret the admin routes are disabled.

## Privacy (what is stored)
- Votes: a salted hash of a random device code kept in the browser, plus the vote.
- Abuse limits: salted hashes of network address and device, kept for minutes to hours.
- Suggestions: the company name and text typed, nothing else.
- Counters: daily totals of visits, concept views, votes and suggestions. No identifiers. Browsers sending Do Not Track or Global Privacy Control are skipped.
- Suggestion text is processed by Cloudflare Workers AI during grouping. It is not sent to any other AI company, and no AI writes text that visitors read.
- Limits worth knowing: one vote per concept per device is only loosely enforced, because clearing browser storage allows a re-vote. Counts are approximate.

## Run it locally
    npm install
    npm run db:local   # create the local database
    npm run dev        # http://localhost:8788
    npm test           # starts a local server, runs the API, content, grouping and source pill tests
    npm run test:discover  # tests for the auto-discover pipeline (no server needed)
    npm run test:a11y  # accessibility check with axe-core (needs a running server and Playwright)

No Cloudflare login is needed locally. Admin routes are enabled in tests by a throwaway token. To use them in dev, create `.dev.vars` containing `ADMIN_TOKEN=anything` and `VOTE_SALT=anything` (it is git-ignored).

## Deploy and operate
The live site is a Cloudflare **Pages** project connected to this repo (branch `main`, no build command, output directory `public`). Notes that cost time before:
- It must be a **Pages** project. A Workers project runs `wrangler deploy` and fails.
- `wrangler.toml` is the source of bindings, so the dashboard cannot add them. The D1 `DB` binding and the Workers AI `AI` binding are declared under both `[env.production]` and `[env.preview]` because bindings are not inherited. The top level has only the database, so local development needs no login.
- Secrets live in the Pages dashboard (Settings, Variables and Secrets): `VOTE_SALT` and `ADMIN_TOKEN`. Without `VOTE_SALT` a weaker built-in salt is used.
- Database tables were created once from `scripts/setup-all.sql` pasted into the D1 Console. Do not run `npm run db:remote` on the live database: it was not created through wrangler, so wrangler would try to run the first migration again and fail. Later table changes needed by new features are applied automatically by `functions/_schema.js`.
- Pushing a branch creates a preview deployment with the same database.
- Optional weekly grouping runs from `.github/workflows/weekly-grouping.yml` (needs the GitHub secrets `SITE_URL` and `ADMIN_TOKEN`).
- Read the daily numbers in the D1 Console: `SELECT day, metric, concept_id, count FROM stat_daily ORDER BY day DESC;` or with `ADMIN_TOKEN`: `GET /api/admin/stats?days=14`.

## Before a public launch
See "Launch blockers" in `STATUS.md`. The main one: set `contactEmail` in `public/js/config.js` so there is a takedown and company-response contact.
