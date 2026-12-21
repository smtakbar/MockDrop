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
  filterDuplicates, pickBadgeColor, extractJson, fill, parseRedditJson,
} from "./lib/discover-lib.mjs";
import { renderComparison } from "./lib/render.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const FIXTURE = flag("fixture");
const DRY = flag("dry-run") || FIXTURE;
const MAX = Math.min(3, Math.max(1, Number((args.find((a) => a.startsWith("--max=")) || "--max=" + (process.env.MAX_CONCEPTS || 1)).split("=")[1]) || 1));
const OUT = join(ROOT, ".discover-out");
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const UA = "MockDropDiscover/1.0 (open-source UX research; reads public feeds politely)";
const log = (...a) => console.log("[discover]", ...a);
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SUBS = ["india", "bangalore", "mumbai", "blinkit", "FuckZepto", "FuckFlipkart", "CreditCardsIndia", "StartUpIndia", "Zomato", "swiggy", "developersIndia"];
const DOMAINS = ["quick commerce", "food delivery", "e-commerce", "fintech UPI", "movie ticketing", "travel booking", "telecom recharge", "ride hailing"];
const ISSUES = ["hidden fee at checkout", "dark pattern pre-checked", "missing toggle option", "cancellation refund not shown"];

// ---------- Step A: Reddit ----------
async function fetchText(url, tries = 3) {
  let last = "no attempt";
  for (let i = 1; i <= tries; i++) {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/atom+xml,application/json,text/xml" }, signal: ctl.signal });
      clearTimeout(t);
      const body = await r.text();
      if (r.ok) return { body, type: r.headers.get("content-type") || "" };
      last = "HTTP " + r.status + (r.status === 429 ? " (rate limited)" : r.status === 403 ? " (blocked)" : "");
      if (r.status === 429 || r.status >= 500) { if (i < tries) await sleep(Math.min(20000, Number(r.headers.get("retry-after") || 0) * 1000 || 3000 * i)); continue; }
      throw new Error(last);
    } catch (e) { last = String(e.message || e); if (/^HTTP 4(?!29)/.test(last) || i === tries) throw new Error(last); await sleep(1500 * i); }
  }
  throw new Error(last);
}
// Tries the Atom feed first, then the JSON listing. Logs what came back when nothing could be read.
async function readFeed(atomUrl) {
  const jsonUrl = atomUrl.replace("/.rss", ".json").replace("search.rss", "search.json");
  let got;
  try { got = await fetchText(atomUrl); }
  catch (e) { log("www.reddit.com: " + e.message + ", trying old.reddit.com"); got = await fetchText(atomUrl.replace("www.reddit.com", "old.reddit.com")); }
  const { body, type } = got;
  let entries = parseRedditAtom(body);
  if (entries.length) return entries;
  const first = body.replace(/\s+/g, " ").slice(0, 160);
  log("atom gave 0 entries (" + body.length + " bytes, " + type + "): " + first);
  try { const j = await fetchText(jsonUrl, 2); entries = parseRedditJson(JSON.parse(j.body)); log("json fallback entries: " + entries.length); }
  catch (e) { log("json fallback failed: " + String(e.message).slice(0, 100) + (/^[<{]/.test(body.trim()) ? "" : " (not xml or json)")); }
  return entries;
}
async function mineReddit() {
  const urls = SUBS.map((s) => "https://www.reddit.com/r/" + s + "/top/.rss?t=month&limit=25");
  for (const d of DOMAINS) for (const i of ISSUES.slice(0, 2)) urls.push("https://www.reddit.com/search.rss?q=" + encodeURIComponent(d + " " + i + " India") + "&sort=new&t=month&limit=25");
  const all = []; let ok = 0, failed = 0, empty = 0;
  for (const u of urls) {
    try { const e = await readFeed(u); all.push(...e); ok++; empty = e.length ? 0 : empty + 1; } catch (e) { failed++; empty++; log("feed failed:", e.message); }
    if (empty >= 4 && !all.length) throw new Error("Reddit returned no readable entries for the first " + empty + " feeds (see the log lines above for what came back). It probably blocks this runner. Stopping early.");
    await sleep(1200);
  }
  log("feeds ok " + ok + ", failed " + failed + ", entries " + all.length);
  if (!all.length) throw new Error("No Reddit entries could be read. Nothing to do.");
  return numberSnippets(relevant(all));
}

// ---------- Gemini ----------
let ai;
async function gemini(prompt, { json = true, search = false } = {}) {
  if (!ai) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    let mod; try { mod = await import("@google/genai"); } catch { throw new Error("@google/genai is not installed. Run: npm i --no-save @google/genai"); }
    ai = new mod.GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  const config = { temperature: 0.4 };
  if (search) config.tools = [{ googleSearch: {} }]; else if (json) config.responseMimeType = "application/json";
  for (let i = 1; i <= 4; i++) {
    try { const r = await ai.models.generateContent({ model: MODEL, contents: prompt, config }); return r.text; }
    catch (e) { const m = String(e.message || e); if (i === 4 || !/429|503|500|overloaded|quota|unavailable/i.test(m)) throw e; await sleep(5000 * i); }
  }
}
const prompt = (name, vars) => fill(readFileSync(join(ROOT, "scripts/prompts", name), "utf8"), vars);
async function askJson(text, opts) { return deepSanitize(extractJson(await gemini(text, opts))); }

async function chatA(snippets) {
  const p = prompt("chat-a-research.md", { SNIPPETS: JSON.stringify(snippets.map((s) => ({ id: s.id, sub: s.sub, text: s.text }))) });
  let res;
  try { res = await askJson(p, { search: true }); }
  catch (e) { log("search-grounded call failed (" + String(e.message).slice(0, 80) + "), retrying without web check"); res = await askJson(p, { json: true }); for (const i of res.ideas || []) i.verification = "not checked online"; }
  const ideas = (res.ideas || []).map((i) => ({ ...i, ...sourceSummary(i.snippet_ids || [], snippets) })).filter((i) => i.threads > 0);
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

function toSiteConcept(c, id) {
  return {
    id, slug: c.slug, product: c.product_slug, category: c.category, title: c.title,
    description: c.description_line_1 + " " + c.description_line_2,
    image: "/assets/concepts/" + c.slug + "-comparison.png",
    headline_estimate: c.headline_estimate,
    assumptions: [...c.estimate_assumptions, "These inputs are MockDrop assumptions, not company data. Not verified."],
    status: "open", source_summary: c.source_summary,
  };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const concepts = readJson("content/concepts.json"), products = readJson("content/products.json");
  const nameOf = Object.fromEntries(products.map((p) => [p.slug, p.name]));
  const existing = concepts.map((c) => ({ slug: c.slug, title: c.title, product_slug: c.product }));
  let snippets, candidates, fixtureSpecs = {};
  if (FIXTURE) {
    const f = readJson("scripts/fixtures/sample-run.json");
    snippets = f.snippets; candidates = f.candidates; fixtureSpecs = f.specs;
    log("fixture mode: no network, nothing written outside .discover-out/");
  } else {
    snippets = await mineReddit();
    log("snippets after filtering:", snippets.length);
    if (snippets.length < 8) throw new Error("Too few relevant snippets (" + snippets.length + "); stopping without a PR.");
    const ideas = await chatA(snippets);
    log("ideas:", ideas.length);
    writeFileSync(join(OUT, "ideas.json"), JSON.stringify(ideas, null, 2));
    const res = await askJson(prompt("chat-b-architect.md", {
      IDEAS: JSON.stringify(ideas.map(({ app, domain, issue, proposed_change, snippet_ids, threads, verification }) => ({ app, domain, issue, proposed_change, snippet_ids, threads, verification }))),
      EXISTING: JSON.stringify(existing), PRODUCTS: JSON.stringify(products.map((p) => p.slug + " = " + p.name)),
      COUNT: String(MAX), CANDIDATES: String(MAX + 3), USED_COLORS: products.map((p) => (p.badge && p.badge.bg) || "").filter(Boolean).join(", ") || "none yet",
    }));
    candidates = res.candidates || [];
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
    if (c.is_new_product && c.brand_badge) { const used = products.concat(newProducts).map((p) => p.badge).filter(Boolean); if (used.some((b) => b.bg.toUpperCase() === (c.brand_badge.bg || "").toUpperCase())) { const [bg, fg] = pickBadgeColor(used); c.brand_badge = { ...c.brand_badge, bg, fg }; } }
    c.source_summary = sourceSummary(c.snippet_ids || [], snippets).text || "Offline fixture, no real sources.";
    const ce = validateConcept(c);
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

  const body = prBody({ made, skipped, snippets, nameOf });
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
    }
    log("wrote", made.length, "concept(s). The workflow opens the Draft PR.");
  }
  log("generated:", made.map((m) => m.c.slug).join(", "));
}

function notes(m) {
  return "# " + m.site.title + "\n\n- Slug: `" + m.c.slug + "`\n- Why chosen: " + m.c.selection_rationale + "\n- Sources: " + m.c.source_summary + "\n- Math check: passed (items, subtotal, total, shared fees)\n\nGenerated by scripts/discover-mocks.mjs. Review before merging. Inputs to the estimate are assumptions, not company data.\n";
}
function prBody({ made, skipped, snippets, nameOf }) {
  const L = ["## Auto-discovered MockDrop concepts (draft)", "", "Generated by `scripts/discover-mocks.mjs`. Review the images and wording, then merge. Nothing here is live until merged.", "", "### Preview", "", "| Slug | Product | Title | Headline | Threads |", "|---|---|---|---|---|"];
  for (const m of made) L.push("| `" + m.c.slug + "` | " + m.c.product_name + " | " + m.site.title + " | " + m.c.headline_estimate + " | " + (m.c.source_summary.match(/across (\d+)/) || [, "0"])[1] + " |");
  if (!made.length) L.push("| none | | | | |");
  L.push("", "### Why each was selected", "");
  for (const m of made) L.push("- `" + m.c.slug + "`: " + m.c.selection_rationale + " " + m.c.source_summary);
  L.push("", "### Checks", "", "- Math validation: PASSED for every concept above (item subtotal, final total, shared fees identical on both phones, no overflow).",
    "- Text checks: PASSED (no em or en dashes, every headline ends with (Estimate), calculation line verified, no vote counts, no quotes, no usernames or URLs).",
    "- Sources: " + snippets.length + " anonymised public snippets were read. No usernames or links were sent to the model.",
    "- Estimates use MockDrop assumptions, not company data. Please sanity check them.");
  if (skipped.length) { L.push("", "### Skipped", ""); for (const s of skipped) L.push("- " + s); }
  L.push("", "### Review checklist", "", "- [ ] Image looks right and shows only generic app names", "- [ ] Description describes the concept, not a claim about the company's current app", "- [ ] Estimate inputs are reasonable", "- [ ] `npm test` passes");
  return L.join("\n") + "\n";
}

main().catch((e) => { console.error("[discover] FAILED:", e.message); process.exit(1); });
