// Finds fresh Indian consumer-app UX complaints, turns the best into MockDrop concepts and comparison PNGs.
// Usage: node scripts/discover-mocks.mjs [--dry-run] [--fixture] [--max=1]
//   --dry-run  write everything to .discover-out/ and leave content/ and public/ untouched
//   --fixture  skip Reddit and Gemini and use scripts/fixtures/sample-run.json (implies --dry-run)
// Needs GEMINI_API_KEY unless --fixture. The PR itself is opened by the GitHub workflow, never by this script.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  deepSanitize, parseRedditAtom, relevant, numberSnippets, sourceSummary, validateSpec, validateConcept,
  filterDuplicates, pickBadgeColor, extractJson, fill, parseRedditJson, parseNewsRss, normalizeIds, normalizeAssumptions, firstArray, candidateFromSite, sourceSignal, validateSignal,
} from "./lib/discover-lib.mjs";
import { renderComparison } from "./lib/render.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const FIXTURE = flag("fixture");
const REWORK = flag("rework");   // rebuild concepts already in a PR (see .github/workflows/pr-commands.yml)
const AVOID = (process.env.AVOID_SLUGS || "").split(",").map((x) => x.trim()).filter(Boolean); // slugs a Rerun must not repeat
const DRY = flag("dry-run") || FIXTURE;
const MAX = Math.min(3, Math.max(1, Number((args.find((a) => a.startsWith("--max=")) || "--max=" + (process.env.MAX_CONCEPTS || 1)).split("=")[1]) || 1));
const OUT = process.env.DISCOVER_OUT || join(ROOT, ".discover-out"); // tests point this at a temp folder
// Free-tier models get retired now and then. The first one that exists is used and remembered for the run.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-flash-latest", "gemini-2.5-flash-lite"].filter(Boolean))];
let modelIdx = 0;
const UA = "MockDropDiscover/1.0 (open-source UX research; reads public feeds politely)";
const log = (...a) => console.log("[discover]", ...a);
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, process.env.DISCOVER_FAST ? 0 : ms)); // DISCOVER_FAST is for tests

const SUBS = ["india", "bangalore", "mumbai", "blinkit", "FuckZepto", "FuckFlipkart", "CreditCardsIndia", "StartUpIndia", "Zomato", "swiggy", "developersIndia"];
const DOMAINS = ["quick commerce", "food delivery", "e-commerce", "fintech UPI", "movie ticketing", "travel booking", "telecom recharge", "ride hailing"];
const REDDIT = process.env.REDDIT_BASE || "https://www.reddit.com";           // overridable for offline tests
const REDDIT_OLD = process.env.REDDIT_BASE ? REDDIT : "https://old.reddit.com";
const NEWS = process.env.NEWS_BASE || "https://news.google.com";
const MIN_SOURCES = Number(process.env.MIN_SOURCES || 2); // a concept needs at least this many distinct sources
const ISSUES = ["hidden fee at checkout", "dark pattern pre-checked", "missing toggle option", "cancellation refund not shown"];

// ---------- Step A: Reddit, then Google News as a second source ----------
async function fetchText(url, tries = 3) {
  let last = "no attempt";
  for (let i = 1; i <= tries; i++) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/atom+xml,application/rss+xml,application/json,text/xml" }, signal: ctl.signal });
      const body = await r.text();
      if (r.ok) return { body, type: r.headers.get("content-type") || "" };
      last = "HTTP " + r.status + (r.status === 429 ? " (rate limited)" : r.status === 403 ? " (blocked)" : "");
      if (!(r.status === 429 || r.status >= 500)) throw new Error(last);
      if (i < tries) await sleep(Math.min(20000, Number(r.headers.get("retry-after") || 0) * 1000 || 3000 * i));
    } catch (e) {
      last = String(e.message || e);
      if (/^HTTP 4(?!29)/.test(last) || i === tries) throw new Error(last);
      await sleep(1500 * i);
    } finally { clearTimeout(t); }
  }
  throw new Error(last);
}
// Atom on www, Atom on old, then the JSON listing on both. A failure or empty answer moves on to the next
// route and never aborts the run. Returns [] if every route fails.
async function readFeed(atomUrl) {
  const jsonUrl = atomUrl.replace(/\.rss\?/, ".json?");
  const routes = [
    ["www atom", atomUrl, parseRedditAtom],
    ["old atom", atomUrl.replace(REDDIT, REDDIT_OLD), parseRedditAtom],
    ["www json", jsonUrl, (b) => parseRedditJson(JSON.parse(b))],
    ["old json", jsonUrl.replace(REDDIT, REDDIT_OLD), (b) => parseRedditJson(JSON.parse(b))],
  ];
  for (const [label, url, parse] of routes) {
    if (label.startsWith("old") && REDDIT_OLD === REDDIT) continue;
    try {
      const { body, type } = await fetchText(url, 2);
      const entries = parse(body);
      if (entries.length) return entries;
      log(label + " gave 0 entries (" + body.length + " bytes, " + type + "): " + body.replace(/\s+/g, " ").slice(0, 120));
    } catch (e) { log(label + ": " + String(e.message).slice(0, 100)); }
  }
  return [];
}
async function mineReddit() {
  const urls = SUBS.map((s) => REDDIT + "/r/" + s + "/top.rss?t=month&limit=25");
  for (const d of DOMAINS) for (const i of ISSUES) urls.push(REDDIT + "/search.rss?q=" + encodeURIComponent(d + " " + i + " India") + "&sort=new&t=month&limit=25");
  const all = []; let empty = 0, tried = 0;
  for (const u of urls) {
    const e = await readFeed(u); tried++; all.push(...e);
    empty = e.length ? 0 : empty + 1;
    if (empty >= 4 && !all.length) { log("WARNING: Reddit gave nothing for the first " + empty + " feeds; it likely blocks this runner. Skipping the rest of Reddit."); break; }
    await sleep(1200);
  }
  log("reddit feeds tried " + tried + ", entries " + all.length);
  return all;
}
async function mineNews() {
  const qs = DOMAINS.map((d, i) => "site:reddit.com " + d + " India app " + ISSUES[i % ISSUES.length]);
  qs.push("site:reddit.com India app dark pattern checkout fee", "India consumer app hidden charges checkout complaint");
  const all = []; let failed = 0;
  for (const q of qs) {
    try { const { body } = await fetchText(NEWS + "/rss/search?q=" + encodeURIComponent(q) + "&hl=en-IN&gl=IN&ceid=IN:en", 2); all.push(...parseNewsRss(body)); }
    catch (e) { failed++; log("news feed failed: " + String(e.message).slice(0, 80)); }
    await sleep(800);
  }
  log("google news feeds " + qs.length + ", failed " + failed + ", entries " + all.length);
  return all;
}

// ---------- Gemini ----------
let ai, lastSources = [];
async function gemini(prompt, { json = true, search = false } = {}) {
  if (!ai) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    let mod; try { mod = await import("@google/genai"); } catch { throw new Error("@google/genai is not installed. Run: npm i --no-save @google/genai"); }
    ai = new mod.GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, ...(process.env.GEMINI_BASE_URL ? { httpOptions: { baseUrl: process.env.GEMINI_BASE_URL } } : {}) });
  }
  const config = { temperature: 0.4 };
  if (search) config.tools = [{ googleSearch: {} }]; else if (json) config.responseMimeType = "application/json";
  for (let i = 1; i <= 4; i++) {
    try {
      const r = await ai.models.generateContent({ model: MODELS[modelIdx], contents: prompt, config });
      lastSources = (((r.candidates || [])[0] || {}).groundingMetadata || {}).groundingChunks || [];
      return r.text;
    }
    catch (e) {
      const m = String(e.message || e);
      if (/"code":\s*404|NOT_FOUND|no longer available|is not found/i.test(m) && modelIdx < MODELS.length - 1) { log("model " + MODELS[modelIdx] + " is not available, trying " + MODELS[modelIdx + 1]); modelIdx++; i--; continue; }
      if (search && /429|RESOURCE_EXHAUSTED|quota/i.test(m)) throw e; // search quota is not worth waiting for; the caller falls back
      if (i === 4 || !/429|503|500|overloaded|quota|unavailable|high demand/i.test(m)) throw e;
      // An overloaded model: after one wait, move to the next model in the list instead of hammering the same one.
      if (/503|overloaded|unavailable|high demand/i.test(m) && i >= 2 && modelIdx < MODELS.length - 1) { log("model " + MODELS[modelIdx] + " is overloaded, trying " + MODELS[modelIdx + 1]); modelIdx++; }
      await sleep(5000 * i);
    }
  }
}
const prompt = (name, vars) => fill(readFileSync(join(ROOT, "scripts/prompts", name), "utf8"), vars);
// Asks for JSON and tries again (up to 3 times) when the answer cannot be parsed.
async function askJson(text, opts) {
  let last;
  for (let i = 1; i <= 3; i++) {
    const raw = await gemini(text, opts);
    try { return deepSanitize(extractJson(raw)); }
    catch (e) { last = e; log("answer was not valid JSON (" + String(e.message).slice(0, 70) + "), asking again " + i + "/3"); }
  }
  throw last;
}

// Domains of the web sources Gemini's Google Search actually used (titles only; no links, no usernames).
function groundedSources(chunks) {
  const doms = new Map();
  for (const c of chunks) { const t = String((c.web && c.web.title) || "").toLowerCase(); if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(t)) doms.set(t, (doms.get(t) || 0) + 1); }
  const n = [...doms.values()].reduce((a, b) => a + b, 0);
  return { n, text: n ? "Found across " + n + " web sources through Google Search grounding: " + [...doms.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([d, k]) => d + " (" + k + ")").join(", ") + "." : "" };
}
async function chatA(snippets) {
  const grounded = snippets.length < 8;
  const note = grounded ? "Few or no snippets could be collected, so the list below may be empty. Use Google Search to find recent public Reddit threads and other public web discussions about UX complaints in Indian consumer apps, and base every idea on what you actually find. Do not invent anything you did not find." : "";
  const p = prompt("chat-a-research.md", { MODE_NOTE: note, SNIPPETS: JSON.stringify(grounded ? [] : snippets.map((s) => ({ id: s.id, sub: s.sub, text: s.text }))) });
  let res;
  if (grounded) {
    res = await askJson(p, { search: true });
    const src = groundedSources(lastSources);
    if (!src.n) throw new Error("Gemini Google Search returned no web sources, so its ideas cannot be trusted. Stopping without a PR.");
    log("grounded discovery: " + src.n + " web sources");
    const ideas = firstArray(res, "ideas").slice(0, 10).map((i, k) => ({ ...i, idea_id: "G" + (k + 1), snippet_ids: ["G" + (k + 1)], threads: src.n, source_text: src.text }));
    return ideas;
  }
  try { res = await askJson(p, { search: true }); }
  catch (e) { log("search-grounded call failed (" + String(e.message).slice(0, 90) + "), continuing without the online check"); res = null; }
  const usable = (r) => firstArray(r, "ideas").map((i) => ({ ...i, snippet_ids: normalizeIds(i.snippet_ids), verification: i.verification || "not checked online" }))
    .map((i) => ({ ...i, ...sourceSummary(i.snippet_ids, snippets) })).filter((i) => i.threads > 0);
  let ideas = usable(res);
  if (!ideas.length) {
    if (res) log("search answer had " + firstArray(res, "ideas").length + " ideas but none matched a snippet id; asking again without search");
    res = await askJson(p, { json: true });
    writeFileSync(join(OUT, "chat-a-raw.json"), JSON.stringify(res, null, 2));
    ideas = usable(res);
    if (!ideas.length) {
      log("first answer had " + firstArray(res, "ideas").length + " ideas, none matched a snippet id; asking once more with the exact ids");
      res = await askJson(p + "\n\nYour previous answer had no valid snippet_ids. Valid ids are exactly: " + snippets.map((s) => s.id).join(", ") + ". Every idea must list at least one of them.", { json: true });
      ideas = usable(res);
    }
  }
  for (const i of ideas) i.verification = i.verification || "not checked online";
  ideas.sort((a, b) => b.threads - a.threads);
  return ideas.slice(0, 10);
}

// ---------- Step B + C ----------
async function chatC(concept, products, firstError) {
  const extraBrands = products.flatMap((p) => [p.name, p.slug]);
  let err = firstError || "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const spec = await askJson(prompt("chat-c-spec.md", { CONCEPT: JSON.stringify(concept), PREVIOUS_ERROR: err ? "Your previous answer failed these checks, fix every one:\n" + err : "" }));
    const errors = validateSpec(spec, { extraBrandWords: extraBrands });
    if (!errors.length) return { spec };
    err = errors.join("\n"); log("spec attempt " + attempt + " failed:\n  " + errors.join("\n  "));
  }
  return { error: err };
}

// Removes sentences copied from the prompt's instructions (for example "Do not claim ...") that a model sometimes echoes.
function stripEchoes(line) { return String(line).replace(/\s*\bDo not (claim|invent|use|write)[^.]*\.?/gi, "").replace(/\s*\bState clearly[^.]*\.?/gi, "").trim(); }

function toSiteConcept(c, id) {
  return {
    id, slug: c.slug, product: c.product_slug, category: c.category, title: c.title,
    description: c.description_line_1 + " " + c.description_line_2,
    image: "/assets/concepts/" + c.slug + "-comparison.png",
    headline_estimate: c.headline_estimate,
    assumptions: [...c.estimate_assumptions, "These inputs are MockDrop assumptions, not company data. Not verified."],
    status: c.status.toLowerCase(), source_summary: c.source_summary,
    ...(c.source_signal ? { source_signal: c.source_signal } : {}),
  };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const concepts = readJson("content/concepts.json"), products = readJson("content/products.json");
  const existing = concepts.map((c) => ({ slug: c.slug, title: c.title, product_slug: c.product }));
  for (const slug of AVOID) existing.push({ slug, title: slug.replace(/-/g, " "), product_slug: "" });
  let snippets, candidates, fixtureSpecs = {}, ideas = [];
  if (FIXTURE) {
    const f = readJson("scripts/fixtures/sample-run.json");
    snippets = f.snippets; candidates = f.candidates; fixtureSpecs = f.specs;
    log("fixture mode: no network, nothing written outside .discover-out/");
  } else {
    const raw = await mineReddit();
    if (raw.length < 8) raw.push(...(await mineNews()));
    snippets = numberSnippets(relevant(raw));
    log("snippets after filtering:", snippets.length);
    if (snippets.length < 8) log("WARNING: too few snippets from Reddit and Google News; switching to Gemini Google Search grounding.");
    ideas = await chatA(snippets);
    log("ideas:", ideas.length);
    if (!ideas.length) throw new Error("Neither the RSS feeds nor Gemini Google Search discovery produced any usable idea. Stopping without a PR.");
    writeFileSync(join(OUT, "ideas.json"), JSON.stringify(ideas, null, 2));
    const res = await askJson(prompt("chat-b-architect.md", {
      IDEAS: JSON.stringify(ideas.map(({ app, domain, issue, proposed_change, snippet_ids, threads, verification }) => ({ app, domain, issue, proposed_change, snippet_ids, threads, verification }))),
      EXISTING: JSON.stringify(existing), PRODUCTS: JSON.stringify(products.map((p) => p.slug + " = " + p.name)),
      COUNT: String(MAX), CANDIDATES: String(MAX + 3), USED_COLORS: products.map((p) => (p.badge && p.badge.bg) || "").filter(Boolean).join(", ") || "none yet",
    }));
    writeFileSync(join(OUT, "chat-b-raw.json"), JSON.stringify(res, null, 2));
    candidates = firstArray(res, "candidates");
    log("chat B returned " + candidates.length + " candidates" + (candidates.length ? "" : " (answer keys: " + Object.keys(res || {}).join(", ") + ")"));
  }
  const { kept, dropped } = filterDuplicates(candidates, existing);
  for (const d of dropped) log("skipped duplicate:", d.slug, "(" + d.reason + ")");

  const made = [], skipped = dropped.map((d) => d.slug + ": " + d.reason);
  let nextId = Math.max(...concepts.map((c) => c.id)) + 1;
  const newProducts = [];
  for (const c of kept) {
    if (made.length >= MAX) break;
    const known = products.find((p) => p.slug === c.product_slug) || newProducts.find((p) => p.slug === c.product_slug);
    c.is_new_product = !known;
    c.estimate_assumptions = normalizeAssumptions((c.estimate_assumptions || []).map(stripEchoes));
    if (c.is_new_product && c.brand_badge) { const used = products.concat(newProducts).map((p) => p.badge).filter(Boolean); if (used.some((b) => b.bg.toUpperCase() === (c.brand_badge.bg || "").toUpperCase())) { const [bg, fg] = pickBadgeColor(used); c.brand_badge = { ...c.brand_badge, bg, fg }; } }
    const gi = ideas.find((i) => i.idea_id && (c.snippet_ids || []).includes(i.idea_id));
    c.source_summary = (gi && gi.source_text) || sourceSummary(c.snippet_ids || [], snippets).text || "Offline fixture, no real sources.";
    const today = new Date().toISOString().slice(0, 10);
    c.source_signal = gi ? { source: "web", label: "Web", source_score: null, thread_count: gi.threads, captured_at: today } : sourceSignal(c.snippet_ids || [], snippets, today);
    const evidence = gi ? gi.threads : sourceSummary(c.snippet_ids || [], snippets).threads;
    if (!FIXTURE && evidence < MIN_SOURCES) { skipped.push(c.slug + ": only " + evidence + " source(s), needs " + MIN_SOURCES); log("skipping", c.slug, "(thin evidence: " + evidence + ")"); continue; }
    const ce = [...validateConcept(c), ...validateSignal(c.source_signal)];
    if (ce.length) { skipped.push(c.slug + ": " + ce.join("; ")); log("concept failed validation:", c.slug, ce); continue; }
    let r;
    if (FIXTURE) { const spec = fixtureSpecs[c.slug]; const errors = validateSpec(spec, { extraBrandWords: products.map((p) => p.name) }); r = errors.length ? { error: errors.join("\n") } : { spec }; }
    else r = await chatC(c, products);
    if (r.error) { skipped.push(c.slug + ": comparison math failed twice: " + r.error.replace(/\n/g, " | ")); log("SKIPPING", c.slug); continue; }
    const png = join(OUT, c.slug + "-comparison.png");
    try { await renderComparison(r.spec, png); } catch (e) { skipped.push(c.slug + ": render failed: " + e.message); log("render failed", c.slug, e.message); continue; }
    const site = toSiteConcept(c, nextId++);
    if (c.is_new_product) newProducts.push({ slug: c.product_slug, name: c.product_name, badge: { text: c.brand_badge.text, bg: c.brand_badge.bg.toUpperCase(), fg: c.brand_badge.fg.toUpperCase() } });
    made.push({ c, site, spec: r.spec, png });
  }

  const body = prBody({ made, skipped, snippets });
  writeFileSync(join(OUT, "pr-body.md"), body);
  writeFileSync(join(OUT, "preview.json"), JSON.stringify({ concepts: made.map((m) => m.site), newProducts, skipped }, null, 2));
  if (!made.length) { log("No concept passed every check. Nothing to publish.", skipped); return; }

  if (DRY) { log("DRY RUN: wrote preview to .discover-out/. content/ and public/ were not changed."); }
  else {
    writeFileSync(join(ROOT, "content/concepts.json"), JSON.stringify([...concepts, ...made.map((m) => m.site)], null, 2) + "\n");
    if (newProducts.length) writeFileSync(join(ROOT, "content/products.json"), JSON.stringify([...products, ...newProducts], null, 2) + "\n");
    mkdirSync(join(ROOT, "content/discovery"), { recursive: true });
    for (const m of made) {
      copyFileSync(m.png, join(ROOT, "public/assets/concepts", m.c.slug + "-comparison.png"));
      writeFileSync(join(ROOT, "content/discovery", m.c.slug + ".md"), notes(m));
      writeFileSync(join(ROOT, "content/discovery", m.c.slug + ".json"), JSON.stringify({ candidate: m.c, spec: m.spec }, null, 2) + "\n"); // lets "Rework this" start from the same data
    }
    log("wrote", made.length, "concept(s). The workflow opens the Draft PR.");
  }
  log("generated:", made.map((m) => m.c.slug).join(", "));
}

function notes(m) {
  return "# " + m.site.title + "\n\n- Slug: `" + m.c.slug + "`\n- Why chosen: " + m.c.selection_rationale + "\n- Sources: " + m.c.source_summary + "\n- Math check: passed (items, subtotal, total, shared fees)\n\nGenerated by scripts/discover-mocks.mjs. Review before merging. Inputs to the estimate are assumptions, not company data.\n";
}
function prBody({ made, skipped, snippets }) {
  const L = ["## Auto-discovered MockDrop concepts (draft)", "", "Generated by `scripts/discover-mocks.mjs`. Review the images and wording, then merge. Nothing here is live until merged.", "", "### Preview", "", "| Slug | Product | Title | Headline | Threads |", "|---|---|---|---|---|"];
  for (const m of made) L.push("| `" + m.c.slug + "` | " + m.c.product_name + " | " + m.site.title + " | " + m.c.headline_estimate + " | " + (m.c.source_summary.match(/across (\d+)/) || [, "0"])[1] + " |");
  if (!made.length) L.push("| none | | | | |");
  L.push("", "### Why each was selected", "");
  for (const m of made) L.push("- `" + m.c.slug + "`: " + m.c.selection_rationale + " " + m.c.source_summary);
  L.push("", "### Checks", "", "- Math validation: PASSED for every concept above (item subtotal, final total, shared fees identical on both phones, no overflow).",
    "- Text checks: PASSED (no em or en dashes, every headline ends with (Estimate), calculation line verified, no vote counts, no quotes, no usernames or URLs).",
    "- Sources: " + snippets.length + " anonymised public snippets were read (zero means Gemini Google Search grounding was used; see each concept). No usernames or links were sent to the model.",
    "- Estimates use MockDrop assumptions, not company data. Please sanity check them.");
  if (skipped.length) { L.push("", "### Skipped", ""); for (const s of skipped) L.push("- " + s); }
  L.push("", "### Review checklist", "", "- [ ] Image looks right and shows only generic app names", "- [ ] Description describes the concept, not a claim about the company's current app", "- [ ] Estimate inputs are reasonable", "- [ ] `npm test` passes");
  return L.join("\n") + "\n";
}

// ---------- "Rework this": rebuild the concepts of an existing PR in place ----------
async function rework() {
  mkdirSync(OUT, { recursive: true });
  const slugs = (process.env.REWORK_SLUGS || "").split(",").map((x) => x.trim()).filter(Boolean);
  const feedback = deepSanitize(String(process.env.REWORK_FEEDBACK || "")).slice(0, 500);
  if (!slugs.length) throw new Error("No concept to rework in this PR.");
  const concepts = readJson("content/concepts.json"), products = readJson("content/products.json");
  const extraBrands = products.flatMap((p) => [p.name, p.slug]);
  const done = [], failed = [];
  for (const slug of slugs) {
    const idx = concepts.findIndex((c) => c.slug === slug);
    if (idx < 0) { failed.push(slug + ": not found in content/concepts.json"); continue; }
    const site = concepts[idx];
    let stored = null; try { stored = readJson("content/discovery/" + slug + ".json"); } catch { /* older PR: rebuild from concepts.json */ }
    const base = { ...(stored ? stored.candidate : candidateFromSite(site, products.find((p) => p.slug === site.product))), is_new_product: false };
    const spec0 = stored ? stored.spec : null;
    let problems = validateConcept(base);
    problems.push(...(spec0 ? validateSpec(spec0, { extraBrandWords: extraBrands }) : ["There is no stored screen design; design a new one."]));
    let err = problems.join("\n"), result = null;
    const png = join(OUT, slug + "-comparison.png");
    for (let attempt = 1; attempt <= 2 && !result; attempt++) {
      const ans = await askJson(prompt("chat-d-rework.md", { CONCEPT: JSON.stringify({ ...base, snippet_ids: undefined }), SPEC: JSON.stringify(spec0), FEEDBACK: feedback || "(none)", ISSUES: err || "(none)" }));
      const cand = { ...base, title: ans.title || base.title, description_line_1: ans.description_line_1 || base.description_line_1, description_line_2: ans.description_line_2 || base.description_line_2,
        headline_estimate: ans.headline_estimate || base.headline_estimate, estimate_assumptions: normalizeAssumptions((ans.estimate_assumptions || []).map(stripEchoes)) };
      const errors = [...validateConcept(cand), ...validateSpec(ans.spec, { extraBrandWords: extraBrands })];
      if (!errors.length) { try { await renderComparison(ans.spec, png); result = { cand, spec: ans.spec }; } catch (e) { errors.push("render failed: " + e.message); } }
      if (!result) { err = errors.join("\n"); log("rework attempt " + attempt + " for " + slug + " failed:\n  " + errors.join("\n  ")); }
    }
    if (!result) { failed.push(slug + ": " + err.replace(/\n/g, " | ")); continue; }
    const updated = { ...toSiteConcept(result.cand, site.id), category: site.category, source_summary: site.source_summary, ...(site.source_signal ? { source_signal: site.source_signal } : {}) };
    concepts[idx] = updated;
    done.push({ c: result.cand, site: updated, spec: result.spec, png });
  }
  const L = ["## Reworked concept(s) (draft)", "", "Rebuilt by `scripts/discover-mocks.mjs --rework` on request. " + (feedback ? "Reviewer feedback used: `" + feedback + "`." : "No extra feedback was given."), "", "| Slug | Title | Headline |", "|---|---|---|"];
  for (const m of done) L.push("| `" + m.c.slug + "` | " + m.site.title + " | " + m.c.headline_estimate + " |");
  L.push("", "- Math and text checks: PASSED again for every concept above (same rules as a new run).", "- Sources are unchanged: " + (done[0] ? done[0].site.source_summary : "n/a"), "- Estimates use MockDrop assumptions, not company data.");
  if (failed.length) { L.push("", "### Could not rework", ""); failed.forEach((f) => L.push("- " + f)); }
  L.push("", "### Review checklist", "", "- [ ] Image looks right and shows only generic app names", "- [ ] Description describes the concept, not a claim about the company's current app", "- [ ] Estimate inputs are reasonable");
  writeFileSync(join(OUT, "pr-body.md"), L.join("\n") + "\n");
  writeFileSync(join(OUT, "rework-result.json"), JSON.stringify({ reworked: done.map((m) => m.c.slug), failed }, null, 2));
  if (!done.length) throw new Error("Rework failed, the PR was left unchanged: " + failed.join("; "));
  if (DRY) { log("DRY RUN: nothing written to content/ or public/."); return; }
  writeFileSync(join(ROOT, "content/concepts.json"), JSON.stringify(concepts, null, 2) + "\n");
  mkdirSync(join(ROOT, "content/discovery"), { recursive: true });
  mkdirSync(join(ROOT, "public/assets/concepts"), { recursive: true });
  for (const m of done) {
    copyFileSync(m.png, join(ROOT, "public/assets/concepts", m.c.slug + "-comparison.png"));
    writeFileSync(join(ROOT, "content/discovery", m.c.slug + ".md"), notes(m));
    writeFileSync(join(ROOT, "content/discovery", m.c.slug + ".json"), JSON.stringify({ candidate: m.c, spec: m.spec }, null, 2) + "\n");
  }
  log("reworked: " + done.map((m) => m.c.slug).join(", ") + (failed.length ? "; failed: " + failed.length : ""));
}

(REWORK ? rework() : main()).catch((e) => { console.error("[discover] FAILED:", e.message); process.exit(1); });
