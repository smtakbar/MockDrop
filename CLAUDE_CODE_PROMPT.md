> HISTORICAL. This is the original build brief from December 2026. It is kept for reference only. Scope and decisions have since changed (any app is allowed, concepts and companies live in content/*.json, grouping is automatic with review). The current truth is in README.md and STATUS.md.

You are continuing work on "MockDrop" in this repo (smtakbar/MockDrop). First read STATUS.md, README.md, wrangler.toml, migrations/ and public/ to see what exists. Then read this whole prompt. It contains the original brief and the current state. Where the CURRENT STATE section changes the brief, the CURRENT STATE section wins.

# CURRENT STATE (overrides the brief where they differ)

Done and pushed to main:
- Phase 0 (plan, decisions, data model in STATUS.md).
- Phase 1 (skeleton): static pages in public/ (index, product, concept, submit, most-wanted, about) with shared nav, footer disclaimer, skip link, mobile-first CSS; D1 schema in migrations/0001_init.sql; product seed (Blinkit, Zepto, Swiggy Instamart) in 0002; functions/api/products.js; wrangler.toml; package.json scripts; folders inbox/, prompts/, public/assets/concepts/, tests/.
- Tested locally with wrangler pages dev: migrations apply, /api/products returns 3 products, all 6 pages return 200.
- Cloudflare Pages serves clean URLs. Link to /about, not /about.html.

Owner decisions already made (do not ask again):
- Build in the existing repo smtakbar/MockDrop.
- Stack: Cloudflare Pages + Pages Functions + D1, plain HTML/CSS/JS, no build step.
- Idea source: Source 2 only, changed to chat paste. The owner pastes each post straight into this chat in the form `Linkedin: [post text]`. Treat every message that starts with `Linkedin:` as exactly one LinkedIn post. No file is involved. Do NOT use Apify, LinkedIn scraping, or browser automation on LinkedIn.
- Submission form queue note wording: "Suggestions are reviewed weekly and the most wanted are rendered into concepts." (not daily).
- Contact email: ON HOLD. Keep the placeholder text "Contact details will be added before launch." Do not invent an email. The email goes in public/js/config.js (contactEmail). The "Work at [Company]? Send an official response" link must read from that same setting and show a plain "coming soon" message while it is null. Before any public launch, list this as a blocker in STATUS.md.
- Cloudflare account exists. The owner still has to connect Pages to the repo and create the D1 database. You are running on the owner's machine, so you can run wrangler login / wrangler d1 create with the owner's help. Ask the owner to complete the browser login step, then paste the database_id into wrangler.toml. Do not guess IDs.

Remaining phases: 2 to 7, in order. After each phase: update STATUS.md, commit with a clear message, push to main, and tell the owner in 3 lines what changed.

Things you must still do correctly:
- Phase 2 is driven by the owner's `Linkedin:` chat messages (see IDEA SEEDING). Do not make up ideas. If the owner has sent no posts, say so plainly and wait.
- Theme grouping has no paid API. You do it yourself in a session when the owner asks, then write the themes to D1 via a migration or a script. It is not automatic. Say this on the About page in plain words.
- Votes: one per concept per device is enforceable only loosely, because clearing browser storage allows a re-vote. State this limitation plainly in STATUS.md and on the About page.
- Share previews: LinkedIn and X read Open Graph tags from the server response. Concept pages need a server-rendered route (a Pages Function, for example /c/:slug) that outputs OG tags with the concept title, headline estimate and image, then loads the normal page. Plan for this in Phase 4.
- Wrangler telemetry or network hosts may be blocked in some environments. If a command fails because of network access, say so and tell the owner what to run themselves.

# ORIGINAL BRIEF

You are building "MockDrop", a public web platform where people see visual, simulated upgrades of existing products and businesses and vote on them. Read this whole brief, then follow the working rules at the end.

GOAL
Users browse a list of products. Each product page shows concept cards: a side-by-side or toggleable "Current vs. Concept" visual mock of the improved screen, a 2-line description, an estimated impact with expandable assumptions, a status badge, and upvote/downvote buttons. Users can also submit their own suggestion, and a concept for it gets created. Employees of the company can see which changes users want most.
Example concept: Blinkit's checkout has a "ring doorbell or not" option. A "need a bag?" option would cut bag costs and plastic waste.

HARD CONSTRAINTS
- I only have a Claude Code subscription. No paid APIs, no paid hosting. Free tiers only.
- Web only, mobile-first, fast, accessible.
- Concepts are unofficial. Every concept image and page carries the label "Unofficial concept. Not affiliated with or endorsed by [company]." Never imply a company made or approved anything.
- No fabricated data: no fake votes, users, quotes, testimonials or savings figures. Every impact estimate must show its assumptions inside an expandable <details> disclosure block and be labelled "Estimate".
- No em dashes in any user-facing text.

MVP SCOPE (do not exceed)
- One category only: Indian quick-commerce apps (Blinkit, Zepto, Swiggy Instamart). Do not add other categories.
- Pages: home (product list), product page (concept cards), concept detail, submit-a-suggestion form, "Most wanted" weekly report page, About and disclaimer page.
- Concept cards and detail:
  - Status badge on every concept (Open, Under Review, Shipped, Archived).
  - Headline impact estimate with a native HTML <details> toggle revealing the exact calculation assumptions.
  - One-click social share button (LinkedIn / X) pre-filling the concept title, headline impact estimate, and direct URL.
  - Clear queue expectation note on the submission form (see CURRENT STATE for the exact wording).
- Votes: one vote per concept per device, with rate limiting. No accounts in v1.
- Suggestion intake: free-text form (product, what to change, why). Group similar suggestions into themes and show a vote count per theme.
- Feedback to companies: a public "Most wanted this week" page per product that a company employee can read without signing in, including a lightweight mailto: or intake link ("Work at [Company]? Send an official response or status update").

SUGGESTED STACK
Cloudflare Pages for the static site, a Cloudflare Worker with D1 for votes and suggestions, plain HTML/CSS/JS or a light framework. Keep it simple enough that I can understand it. (Decision recorded: see CURRENT STATE.)

DATA MODEL
product, concept (id, product, title, 2-line description, before_image_path, after_image_path, headline_estimate, estimate_assumptions, status), vote, suggestion, theme. (Implemented in migrations/0001_init.sql, plus flag, stat_daily and rate_limit tables. Any schema change goes in a new numbered migration. Never edit an applied migration.)

PHASES
0. Plan. DONE.
1. Skeleton. DONE.
2. Idea intake (see IDEA SEEDING).
3. Concept creation with image pauses (see IMAGE PROTOCOL).
4. Product and concept pages, voting backend, abuse limits, share links.
5. Suggestion form, theme grouping, "Most wanted" page with employee response link.
6. Disclaimer, moderation (flag button, takedown route), accessibility check, tests.
7. Pilot instrumentation: count visits, concept views, votes, suggestions. No personal data.
After each phase: update STATUS.md, commit with a clear message, push, and tell me in 3 lines what changed.

IDEA SEEDING (LinkedIn, chat paste)
The owner sends posts in chat, one per message, as `Linkedin: [post text]`. Each such message is one post. The owner may send many in a row, and may send several posts in one message separated by blank lines or numbering; if it is unclear where one post ends, ask.
For every `Linkedin:` message:
1. Ignore any name, profile link, company-of-poster or other personal detail. Never write them anywhere.
2. Reduce the post to a 2-line idea summary: the product, the change, and the benefit. If the post is not about Blinkit, Zepto or Swiggy Instamart, or suggests no concrete improvement, say so in one line and skip it.
3. Add it to inbox/candidates.md (create it, gitignored). Store only: candidate number, product, 2-line summary, source label "LinkedIn post", and a count of how many posts suggested it. If it duplicates an existing candidate, increase that candidate's count instead of adding a new one.
4. Never store or commit the full post text, anywhere. Do not echo the post back.
5. Reply with one line only: "Logged as #N (count X)" or "Merged into #N (count X)" or "Skipped: reason".
When the owner says "done" (or asks for the list), print the numbered candidate list (number, product, 2-line summary, post count), highest count first, then STOP and let me pick which numbers to keep. Only picked ones become concepts. If fewer than 5 candidates exist, say so plainly and ask whether to wait for more posts.

IMAGE PROTOCOL (Gemini)
You cannot generate images. For every concept that needs one:
1. Write a ready-to-paste Gemini image prompt to prompts/<concept-id>.md and print it in chat. It must specify: a side-by-side comparison showing a generic "Current" screen on the left and the "Concept" screen on the right (or two separate 9:16 phone screenshots), the exact new element and its text, the surrounding screen layout in generic terms, flat UI style, and a visible "Concept" label. Do not use real logos.
2. Then STOP. Write "Waiting for image <concept-id>" and do nothing that depends on it. You may continue independent work only.
3. When I return, I will give you the image(s) as a file path or pasted image. Save to assets/concepts/<concept-id>-before.png and assets/concepts/<concept-id>-after.png (or a single comparison image), under public/ so they are served. Verify they exist and open, then resume exactly where you stopped.
If I send several images, match them to concept ids by the order and names I give, and ask if unsure.

WORKING RULES
- Ask me questions instead of assuming. Batch them.
- Keep STATUS.md current. If anything is unverified or incomplete, say so plainly.
- Before building something, say in two lines what you will build. When finished, say what exists and what is not done.
- Test what you build and show the result.
- Check licensing and terms before using any outside data source or library.

# START NOW
Begin Phase 2. Reply in one line telling me to send posts as `Linkedin: [post text]`, and to say "done" when finished. Then wait. Do not read or create any other input file.
