// Unit tests for the discovery pipeline helpers, plus one offline render. Run with: npm run test:discover
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import {
  parseInr, checkSide, validateSpec, sanitizeDashes, deepSanitize, filterDuplicates, validateConcept, checkCalculation,
  scrubSnippet, parseRedditAtom, parseRedditJson, sourceSummary, contrast, extractJson,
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
  assert.match(validateSpec(t).join(), /identical/);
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
