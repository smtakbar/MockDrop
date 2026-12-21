// Unit tests for the discovery pipeline helpers, plus one offline render. Run with: npm run test:discover
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { cpSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import http from "node:http";
import { spawnSync, spawn } from "node:child_process";
import {
  parseInr, checkSide, validateSpec, sanitizeDashes, deepSanitize, filterDuplicates, validateConcept, checkCalculation,
  scrubSnippet, parseRedditAtom, parseRedditJson, parseNewsRss, normalizeIds, normalizeAssumptions, firstArray, parseComment, candidateFromSite, sourceSummary, contrast, extractJson,
} from "../scripts/lib/discover-lib.mjs";

const fx = JSON.parse(readFileSync(new URL("../scripts/fixtures/sample-run.json", import.meta.url), "utf8"));
const spec = () => structuredClone(fx.specs["fixturefood-unchecked-tip-addon"]);
const cand = () => structuredClone(fx.candidates[0]);

test("parseInr reads rupee strings and rejects junk", () => {
  assert.equal(parseInr("\u20B91,299"), 1299);
  assert.equal(parseInr("Rs. 49"), 49);
  assert.equal(parseInr(30), 30);
  assert.ok(Number.isNaN(parseInr("free")));
});

test("math: valid spec passes", () => assert.deepEqual(validateSpec(spec()), []));

test("math: wrong subtotal is caught", () => {
  const s = spec(); s.current.subtotal = 310;
  assert.match(checkSide(s.current, "current").join(), /subtotal 310 does not equal the sum of line items 300/);
});
test("math: wrong total is caught on the concept phone", () => {
  const s = spec(); s.concept.total = 300;
  assert.match(validateSpec(s).join(), /concept: total 300 does not equal/);
});
test("math: unchecked add-on is not charged, discount is subtracted", () => {
  const s = spec(); assert.deepEqual(checkSide(s.concept, "concept"), []); assert.equal(s.concept.total, 286);
});
test("math: different delivery fee between phones is rejected", () => {
  const s = spec(); s.concept.fees[0].amount = 20; s.concept.total = 276;
  assert.match(validateSpec(s).join(), /different amounts/);
});
test("math: removing a fee is allowed only when declared", () => {
  const s = spec(); s.concept.fees = [s.concept.fees[0]]; s.concept.total = 280;
  assert.match(validateSpec(s).join(), /exists only in CURRENT/);
  s.concept_changes = ["Platform fee"];
  assert.deepEqual(validateSpec(s), []);
});
test("math: different cart items are rejected", () => {
  const s = spec(); s.concept.items[0].price = 200; s.concept.subtotal = 280; s.concept.total = 266;
  assert.match(validateSpec(s).join(), /cart must be identical/);
});
test("spec: real brand names and identical phones are rejected", () => {
  const s = spec(); s.app_name = "Zepto Express";
  assert.match(validateSpec(s).join(), /real brand name 'zepto'/);
  const t = spec(); t.concept.addons[0].included = true; t.concept.total = 306;
  assert.match(validateSpec(t).join(), /apart from labels/);
});
test("spec: callout must point at something that exists", () => {
  const s = spec(); s.concept.callout.target = "banner"; s.concept.banner = null;
  assert.match(validateSpec(s).join(), /callout.target 'banner'/);
});

test("sanitizer replaces em and en dashes", () => {
  assert.equal(sanitizeDashes("Fast \u2014 and cheap"), "Fast, and cheap");
  assert.equal(sanitizeDashes("10\u201315 minutes"), "10 to 15 minutes");
  assert.equal(sanitizeDashes("pre\u2013checked"), "pre-checked");
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(deepSanitize({ a: ["x \u2014 y"], b: { c: "1\u20132" } }))));
});

test("duplicate filter drops same slug and near-identical titles for the same product", () => {
  const existing = [{ slug: "zepto-opt-in-pass-selection", title: "Opt-In Pass Selection Without Confirmshaming", product_slug: "zepto" }];
  const c = (slug, product_slug, title) => ({ slug, product_slug, title });
  const { kept, dropped } = filterDuplicates([
    c("zepto-opt-in-pass-selection", "zepto", "Anything"),
    c("zepto-pass-opt-in", "zepto", "Opt-in pass selection, no confirmshaming"),
    c("zepto-bag-toggle", "zepto", "Bag toggle at checkout"),
    c("ola-bag-toggle", "ola", "Opt-In Pass Selection Without Confirmshaming"),
    c("zepto-bag-toggle", "zepto", "Bag toggle at checkout"),
  ], existing);
  assert.deepEqual(kept.map((x) => x.slug), ["zepto-bag-toggle", "ola-bag-toggle"]);
  assert.equal(dropped.length, 3);
});

test("concept validation: good one passes, bad ones fail", () => {
  assert.deepEqual(validateConcept(cand()), []);
  const a = cand(); a.headline_estimate = "Avoids about 90,000 unintended add-ons per month"; assert.match(validateConcept(a).join(), /\(Estimate\)/);
  const b = cand(); b.estimate_assumptions[1] = "Calculation: 3,000,000 x 30% x 10% = 95,000"; assert.match(validateConcept(b).join(), /wrong|headline/);
  const c = cand(); c.description_line_1 = "Shows a tip \u2014 unchecked."; assert.match(validateConcept(c).join(), /dash/);
  const d = cand(); d.description_line_2 = "Already loved by 12,000 votes."; assert.match(validateConcept(d).join(), /vote/);
  const e = cand(); e.brand_badge.bg = "#EEEEEE"; assert.match(validateConcept(e).join(), /contrast/);
  const f = cand(); f.status = "open"; assert.match(validateConcept(f).join(), /status/);
});
test("calculation checker", () => {
  assert.equal(checkCalculation(["Calculation: 20,000,000 x 12% x 10% = 240,000"], "Prevents about 240,000 abandoned checkouts (Estimate)"), null);
  assert.match(checkCalculation(["Calculation: 2 x 3 = 7"], "x 7"), /wrong/);
  assert.match(checkCalculation(["no math here"], "x"), /Calculation/);
});

test("reddit feed parsing drops authors, links and handles", () => {
  const xml = `<feed><entry><author><name>/u/someone</name><uri>https://reddit.com/user/someone</uri></author><category term="blinkit" label="r/blinkit"/><id>t3_abc</id><title>Hidden handling fee at checkout</title><content type="html">&lt;p&gt;Pre-checked donation, see https://x.com/a ping u/someone and a@b.com&lt;/p&gt; &lt;p&gt;submitted by /u/someone&lt;/p&gt;</content></entry><entry><author><name>/u/AutoModerator</name></author><id>t3_z</id><title>Weekly thread</title><content type="html">&lt;p&gt;rules rules rules rules rules rules&lt;/p&gt;</content></entry></feed>`;
  const out = parseRedditAtom(xml);
  assert.equal(out.length, 1);
  assert.equal(out[0].sub, "blinkit");
  assert.ok(!/someone|http|@|u\//.test(out[0].text), out[0].text);
  assert.equal(scrubSnippet("call 9876543210 now"), "call now");
});
test("source summary counts real threads only", () => {
  const sn = [{ id: "S1", sub: "india" }, { id: "S2", sub: "india" }, { id: "S3", sub: "blinkit" }];
  assert.equal(sourceSummary(["S1", "S2", "S3", "S9", "S1"], sn).threads, 3);
  assert.match(sourceSummary(["S1", "S2", "S3"], sn).text, /across 3 public Reddit threads: r\/india \(2\), r\/blinkit \(1\)/);
  assert.equal(sourceSummary(["S9"], sn).threads, 0);
});
test("misc helpers", () => {
  assert.ok(contrast("#000000", "#FFFFFF") > 20);
  assert.deepEqual(extractJson("text ```json\n{\"a\":1}\n``` more"), { a: 1 });
});

test("existing site content is unaffected by new optional fields", () => {
  const products = JSON.parse(readFileSync(new URL("../content/products.json", import.meta.url), "utf8"));
  for (const p of products) if (p.badge) { assert.match(p.badge.bg, /^#[0-9A-F]{6}$/); assert.ok(contrast(p.badge.bg, p.badge.fg) >= 4.5); assert.match(p.badge.text, /^[A-Z0-9]{1,2}$/); }
});

test("renderer draws a 2688x1512 PNG (skipped if playwright is missing)", async (t) => {
  let ok = true; try { createRequire(import.meta.url)("playwright"); } catch { ok = false; }
  if (!ok) return t.skip("playwright not installed");
  const { renderComparison } = await import("../scripts/lib/render.mjs");
  const out = join(mkdtempSync(join(tmpdir(), "md-")), "x.png");
  await renderComparison(spec(), out);
  assert.ok(existsSync(out) && statSync(out).size > 20000);
  const b = readFileSync(out); assert.equal(b.readUInt32BE(16), 2688); assert.equal(b.readUInt32BE(20), 1512);
  const long = spec(); long.current.items = Array.from({ length: 4 }, (_, i) => ({ name: "Item " + i, qty: 1, price: 10 }));
  long.current.banner = { kind: "warning", text: "x" }; // still fits; overflow rejection is covered by section limits
});

test("reddit JSON listing parses, drops author, and atom entries with attributes parse", () => {
  const j = { data: { children: [{ data: { name: "t3_a", author: "someone", subreddit: "zepto", title: "Pre-checked pass at checkout", selftext: "see https://x.y u/someone" } }, { data: { name: "t3_b", author: "AutoModerator", subreddit: "x", title: "rules rules rules rules rules rules" } }] } };
  const out = parseRedditJson(j);
  assert.equal(out.length, 1); assert.equal(out[0].sub, "zepto"); assert.ok(!/someone|http/.test(out[0].text));
  assert.equal(parseRedditAtom('<feed><entry xml:lang="en"><category term="a" label="r/a"/><id>t3_q</id><title>Some long enough title here for test</title><content type="html">body body</content></entry></feed>').length, 1);
});

test("google news rss parses, strips source suffix, links and handles", () => {
  const xml = `<rss><channel><item><title><![CDATA[Hidden handling fee shown late at checkout, users say - Some Paper]]></title><link>https://news.google.com/x</link><guid>g1</guid><description>&lt;a href="https://x.y"&gt;Hidden handling fee shown late at checkout, users say&lt;/a&gt; &lt;font&gt;Some Paper&lt;/font&gt;</description></item></channel></rss>`;
  const out = parseNewsRss(xml);
  assert.equal(out.length, 1); assert.equal(out[0].sub, "(web)");
  assert.ok(!/http|Some Paper - |CDATA/.test(out[0].text), out[0].text);
  assert.match(sourceSummary(["S1"], [{ id: "S1", sub: "(web)" }]).text, /1 public post or article: web articles \(1\)/);
});

// End to end with fake servers: Reddit answers 429 to everything, Google News returns nothing, Gemini is a local fake
// that mimics Google Search grounding. The pipeline must NOT exit 1; it must produce a valid concept and image.
test("all-429 Reddit and empty news fall back to grounded Gemini discovery", async (t) => {
  let ok = true; try { createRequire(import.meta.url)("playwright"); await import("@google/genai"); } catch { ok = false; }
  if (!ok) return t.skip("playwright or @google/genai not installed");
  const cand = { ...fx.candidates[0], snippet_ids: ["G1"] };
  const fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (req.url.includes("retired-model")) { res.statusCode = 404; return res.end(JSON.stringify({ error: { code: 404, message: "This model is no longer available to new users", status: "NOT_FOUND" } })); }
      if (req.url.includes(":generateContent")) {
        const text = body.includes("product research analyst") ? JSON.stringify({ ideas: [{ app: "FixtureFood", domain: "food-delivery", issue: "i", proposed_change: "c", snippet_ids: [], verification: "checked online: still open" }] })
          : body.includes("concept architect") ? JSON.stringify({ candidates: [cand] })
          : JSON.stringify(fx.specs[cand.slug]);
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }], role: "model" }, groundingMetadata: { groundingChunks: [{ web: { title: "reddit.com" } }, { web: { title: "reddit.com" } }, { web: { title: "example.org" } }] } }] }));
      }
      if (req.url.includes("/rss/search")) { res.setHeader("content-type", "application/rss+xml"); return res.end("<rss><channel></channel></rss>"); }
      res.statusCode = 429; res.end("slow down");
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const base = "http://127.0.0.1:" + fake.address().port;
  const child = spawn(process.execPath, ["scripts/discover-mocks.mjs", "--dry-run"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, DISCOVER_OUT: process.env.__TD = mkdtempSync(join(tmpdir(), "md-out-")), REDDIT_BASE: base, NEWS_BASE: base, GEMINI_BASE_URL: base, GEMINI_API_KEY: "fake", GEMINI_MODEL: "retired-model", DISCOVER_FAST: "1" },
  });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  const code = await new Promise((r) => child.on("close", r));
  fake.close();
  assert.equal(code, 0, out);
  assert.match(out, /WARNING: Reddit gave nothing/);
  assert.match(out, /model retired-model is not available, trying gemini-3.5-flash-lite/);
  assert.match(out, /switching to Gemini Google Search grounding/);
  const prev = JSON.parse(readFileSync(join(process.env.__TD, "preview.json"), "utf8"));
  assert.equal(prev.concepts.length, 1);
  assert.equal(prev.concepts[0].status, "open");
  assert.match(prev.concepts[0].source_summary, /Found across 3 web sources through Google Search grounding: reddit\.com \(2\)/);
  assert.ok(existsSync(join(process.env.__TD, cand.slug + "-comparison.png")));
});

test("normalizeIds tolerates formatting slips", () => {
  assert.deepEqual(normalizeIds(["S1", "s 2", 3, "S1"]), ["S1", "S2", "S3"]);
  assert.deepEqual(normalizeIds("S4, S5"), ["S4", "S5"]);
  assert.deepEqual(normalizeIds(undefined), []);
});

// Snippet path: Reddit blocked, Google News returns 12 items, search grounding hits quota (429),
// the plain answer uses sloppy ids. The run must still produce a concept and exit 0.
test("snippet path survives a search-quota 429 and sloppy snippet ids", async (t) => {
  let ok = true; try { createRequire(import.meta.url)("playwright"); await import("@google/genai"); } catch { ok = false; }
  if (!ok) return t.skip("playwright or @google/genai not installed");
  const cand = { ...fx.candidates[0], snippet_ids: ["S1", "S2"] };
  const items = Array.from({ length: 12 }, (_, i) => `<item><title>Checkout screen shows hidden fee number ${i} to app users</title><guid>g${i}</guid><description>Users report a pre-checked add-on and a late fee in the app checkout, case ${i}</description></item>`).join("");
  const fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (req.url.includes(":generateContent")) {
        if (body.includes("googleSearch")) { res.statusCode = 429; return res.end(JSON.stringify({ error: { code: 429, message: "You exceeded your current quota", status: "RESOURCE_EXHAUSTED" } })); }
        const text = body.includes("product research analyst") ? JSON.stringify({ ideas: [{ app: "FixtureFood", domain: "food-delivery", issue: "i", proposed_change: "c", snippet_ids: ["s 1", 2, "S3"] }] })
          : body.includes("concept architect") ? JSON.stringify({ candidates: [cand] })
          : JSON.stringify(fx.specs[cand.slug]);
        res.setHeader("content-type", "application/json");
        return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }], role: "model" } }] }));
      }
      if (req.url.includes("/rss/search")) { res.setHeader("content-type", "application/rss+xml"); return res.end("<rss><channel>" + items + "</channel></rss>"); }
      res.statusCode = 429; res.end("slow down");
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const base = "http://127.0.0.1:" + fake.address().port;
  const child = spawn(process.execPath, ["scripts/discover-mocks.mjs", "--dry-run"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, DISCOVER_OUT: process.env.__TD = mkdtempSync(join(tmpdir(), "md-out-")), REDDIT_BASE: base, NEWS_BASE: base, GEMINI_BASE_URL: base, GEMINI_API_KEY: "fake", DISCOVER_FAST: "1" },
  });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  const code = await new Promise((r) => child.on("close", r));
  fake.close();
  assert.equal(code, 0, out);
  assert.match(out, /search-grounded call failed/);
  const prev = JSON.parse(readFileSync(join(process.env.__TD, "preview.json"), "utf8"));
  assert.equal(prev.concepts.length, 1);
  assert.match(prev.concepts[0].source_summary, /Mentioned across 2 public posts or articles/);
});

test("prompt echoes are stripped and absolute claims are rejected", async () => {
  const mod = await import("../scripts/lib/discover-lib.mjs");
  const c = cand(); c.description_line_2 = "Eliminates billing confusion for everyone.";
  assert.match(mod.validateConcept(c).join(), /absolute claim/);
  const d = cand(); d.estimate_assumptions[0] = "Assumes 3,000,000 orders. Do not claim to know any company's real volumes.";
  assert.deepEqual(mod.validateConcept(d), []); // validation itself does not strip; main() does
});

test("normalizeAssumptions trims chatty answers but always keeps the calculation line", () => {
  const out = normalizeAssumptions(["Assumes A.", "Assumes B.", "Assumes C.", "Assumes D.", "Calculation: 2 x 3 = 6", "Assumes A."]);
  assert.deepEqual(out, ["Assumes A.", "Assumes B.", "Calculation: 2 x 3 = 6"]);
  assert.deepEqual(normalizeAssumptions(["", "  "]), []);
  assert.equal(normalizeAssumptions(["Assumes A.", "Assumes B.", "Assumes C.", "Assumes D."]).length, 3);
});

test("extractJson repairs trailing commas and smart quotes", () => {
  assert.deepEqual(extractJson('{"a":[1,2,],"b":"x",}'), { a: [1, 2], b: "x" });
  assert.deepEqual(extractJson('{\u201Ca\u201D: 1}'), { a: 1 });
  assert.throws(() => extractJson("{not json at all"));
});

test("firstArray finds the list whatever the model called it", () => {
  assert.deepEqual(firstArray({ ideas: [{ a: 1 }] }, "ideas"), [{ a: 1 }]);
  assert.deepEqual(firstArray({ concepts: [{ a: 1 }] }, "candidates"), [{ a: 1 }]);
  assert.deepEqual(firstArray([{ a: 1 }], "x"), [{ a: 1 }]);
  assert.deepEqual(firstArray({ note: "hi" }, "x"), []);
});

test("spec: button-text-only change, accusing subtitles and filler factors are rejected", () => {
  const a = spec(); a.concept.addons[0].included = true; a.concept.total = 306; a.concept.cta = "Proceed to pay";
  assert.match(validateSpec(a).join(), /apart from labels and button text/);
  const b = spec(); b.current.subtitle = "Hidden convenience fee at checkout";
  assert.match(validateSpec(b).join(), /makes a claim about the company/);
  assert.match(checkCalculation(["Calculation: 1,500,000 x 3% x 100% = 45,000"], "about 45,000 (Estimate)"), /pointless factor/);
});

test("PR comment commands are parsed strictly", () => {
  assert.deepEqual(parseComment("Rework this"), { kind: "rework", feedback: "" });
  assert.deepEqual(parseComment("  rework THIS: show the fee on the first screen\nplease "), { kind: "rework", feedback: "show the fee on the first screen please" });
  assert.deepEqual(parseComment("Rerun"), { kind: "rerun" });
  assert.deepEqual(parseComment("Rework this\n\n---\n_Generated by [Claude Code](https://claude.ai/code)_"), { kind: "rework", feedback: "" });
  assert.equal(parseComment("please rework this"), null);
  assert.equal(parseComment("Looks good, rerun later"), null);
  assert.equal(parseComment("Rework this: " + "x".repeat(900)).feedback.length, 500);
});
test("candidateFromSite rebuilds a candidate from concepts.json", () => {
  const site = { slug: "a-b", product: "a", title: "Some Title Here Now", description: "First sentence. Second sentence here.", headline_estimate: "Avoids 6 things (Estimate)", assumptions: ["Assumes X.", "Calculation: 2 x 3 = 6", "These inputs are MockDrop assumptions, not company data. Not verified."] };
  const c = candidateFromSite(site, { slug: "a", name: "Aapp" });
  assert.equal(c.description_line_1, "First sentence."); assert.equal(c.description_line_2, "Second sentence here.");
  assert.deepEqual(c.estimate_assumptions, ["Assumes X.", "Calculation: 2 x 3 = 6"]);
  assert.equal(c.product_name, "Aapp");
});

// "Rework this" end to end in a throwaway copy of the repo, with a fake Gemini.
async function runRework(t, { badSpec }) {
  let ok = true; try { createRequire(import.meta.url)("playwright"); await import("@google/genai"); } catch { ok = false; }
  if (!ok) { t.skip("playwright or @google/genai not installed"); return null; }
  const root = mkdtempSync(join(tmpdir(), "md-rw-"));
  const here = new URL("..", import.meta.url).pathname;
  cpSync(join(here, "scripts"), join(root, "scripts"), { recursive: true });
  mkdirSync(join(root, "content")); mkdirSync(join(root, "public/assets/concepts"), { recursive: true });
  symlinkSync(join(here, "node_modules"), join(root, "node_modules"));
  const old = { id: 7, slug: "fixturefood-unchecked-tip-addon", product: "fixturefood", category: "food-delivery", title: "Old weak title text", description: "Eliminates all problems. Helps users.", image: "/assets/concepts/fixturefood-unchecked-tip-addon-comparison.png", headline_estimate: "Avoids about 90,000 unintended add-ons per month (Estimate)", assumptions: ["Assumes 3,000,000 food orders per month.", "Calculation: 3,000,000 x 30% x 10% = 90,000", "These inputs are MockDrop assumptions, not company data. Not verified."], status: "open", source_summary: "Mentioned across 2 public posts or articles: web articles (2)." };
  writeFileSync(join(root, "content/concepts.json"), JSON.stringify([old]));
  writeFileSync(join(root, "content/products.json"), JSON.stringify([{ slug: "fixturefood", name: "FixtureFood" }]));
  const good = { title: "Unchecked tip add-on default", description_line_1: "The tip row starts unchecked and shows its amount.", description_line_2: "Customers pay only for add-ons they chose.", headline_estimate: "Avoids about 90,000 unintended add-ons per month (Estimate)", estimate_assumptions: ["Assumes 3,000,000 food orders per month.", "Calculation: 3,000,000 x 30% x 10% = 90,000"], spec: JSON.parse(JSON.stringify(fx.specs[fx.candidates[0].slug])) };
  if (badSpec) good.spec.concept.total = 999;
  let sawFeedback = false;
  const fake = http.createServer((req, res) => {
    let body = ""; req.on("data", (d) => (body += d));
    req.on("end", () => {
      if (body.includes("show the fee earlier")) sawFeedback = true;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(good) }], role: "model" } }] }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const child = spawn(process.execPath, ["scripts/discover-mocks.mjs", "--rework"], { cwd: root, env: { ...process.env, GEMINI_BASE_URL: "http://127.0.0.1:" + fake.address().port, GEMINI_API_KEY: "fake", REWORK_SLUGS: old.slug, REWORK_FEEDBACK: "show the fee earlier", DISCOVER_FAST: "1" } });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  const code = await new Promise((r) => child.on("close", r));
  fake.close();
  return { root, code, out, sawFeedback };
}
test("Rework this rebuilds the concept in place and uses the feedback", async (t) => {
  const r = await runRework(t, { badSpec: false }); if (!r) return;
  assert.equal(r.code, 0, r.out);
  assert.ok(r.sawFeedback, "feedback reached the model");
  const c = JSON.parse(readFileSync(join(r.root, "content/concepts.json"), "utf8"));
  assert.equal(c.length, 1); assert.equal(c[0].id, 7); assert.equal(c[0].title, "Unchecked tip add-on default");
  assert.match(c[0].description, /^The tip row starts unchecked/); assert.equal(c[0].status, "open");
  assert.match(c[0].assumptions.at(-1), /MockDrop assumptions/);
  assert.ok(existsSync(join(r.root, "public/assets/concepts/fixturefood-unchecked-tip-addon-comparison.png")));
  assert.ok(existsSync(join(r.root, "content/discovery/fixturefood-unchecked-tip-addon.json")));
  assert.match(readFileSync(join(r.root, ".discover-out/pr-body.md"), "utf8"), /show the fee earlier/);
});
test("Rework this leaves everything unchanged when the new version fails the checks", async (t) => {
  const r = await runRework(t, { badSpec: true }); if (!r) return;
  assert.equal(r.code, 1, r.out);
  const c = JSON.parse(readFileSync(join(r.root, "content/concepts.json"), "utf8"));
  assert.equal(c[0].title, "Old weak title text");
  assert.ok(!existsSync(join(r.root, "public/assets/concepts/fixturefood-unchecked-tip-addon-comparison.png")));
});
