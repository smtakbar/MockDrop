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
- Idea source: Source 2 only. The owner pastes post text into inbox/linkedin.md. Do NOT use Apify, LinkedIn scraping, or browser automation on LinkedIn.
- Submission form queue note wording: "Suggestions are reviewed weekly and the most wanted are rendered into concepts." (not daily).
- Contact email: ON HOLD. Keep the placeholder text "Contact details will be added before launch." Do not invent an email. The email goes in public/js/config.js (contactEmail). The "Work at [Company]? Send an official response" link must read from that same setting and show a plain "coming soon" message while it is null. Before any public launch, list this as a blocker in STATUS.md.
- Cloudflare account exists. The owner still has to connect Pages to the repo and create the D1 database. You are running on the owner's machine, so you can run wrangler login / wrangler d1 create with the owner's help. Ask the owner to complete the browser login step, then paste the database_id into wrangler.toml. Do not guess IDs.

Remaining phases: 2 to 7, in order. After each phase: update STATUS.md, commit with a clear message, push to main, and tell the owner in 3 lines what changed.

Things you must still do correctly:
- Phase 2 starts by reading inbox/linkedin.md. If it is empty or missing, say so plainly and stop. Ask the owner to paste posts. Do not make up ideas.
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

IDEA SEEDING (LinkedIn, Source 2 only)
The owner pastes post text into inbox/linkedin.md.
- Write a numbered list of candidate ideas, each as a 2-line summary: the product, the change, and the benefit.
- Merge duplicates and note how many posts suggested each.
- Store only the summary and a source label ("LinkedIn post"). Never store names, profile links, or full post text. Do not commit inbox/linkedin.md to git (add it to .gitignore), and do not copy post text into any committed file.
- STOP and let me pick which numbers to keep. Only picked ones become concepts.
If the file is empty or has little, say so plainly and ask me to paste more.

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
Begin with Phase 2. Read inbox/linkedin.md. If it has posts, produce the numbered candidate list and stop for my picks. If it is empty, tell me plainly and stop.
