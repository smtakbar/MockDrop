// Source signal ("Reddit · 25 upvotes") tests: it must never touch vote totals, must fall back honestly, and must render cleanly.
// The last test needs the dev server (scripts/test.sh starts it) and skips itself if it is not running.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { normalizeSignal, attachSignal } from "../functions/_source.js";
import { sourceSignal, validateSignal, parseRedditJson, parseRedditAtom, numberSnippets } from "../scripts/lib/discover-lib.mjs";

const require = createRequire(import.meta.url);
const Source = require("../public/js/source.js");
const concepts = JSON.parse(readFileSync(new URL("../content/concepts.json", import.meta.url), "utf8"));

// Minimal DOM stand-in so the pill builder can run without a browser.
const doc = { createElement: (tag) => { const attrs = {}; const kids = []; const n = { tag, className: "", textContent: "", attrs, kids, setAttribute: (k, v) => { attrs[k] = v; }, appendChild: (c) => { kids.push(c); return c; } }; return n; } };
const textOf = (n) => (n.kids.length ? n.kids.map(textOf).join("") : n.textContent || "");

test("(a) source_signal never leaks into MockDrop vote totals", () => {
  const row = { id: 7, slug: "x", up: 0, down: 0 };
  const out = attachSignal(row, { source_signal: { source: "reddit", label: "Reddit", source_score: 25, thread_count: 4, captured_at: "2026-12-21" } });
  assert.equal(out.up, 0); assert.equal(out.down, 0);
  assert.equal(out.source_signal.source_score, 25);
  assert.deepEqual(row, { id: 7, slug: "x", up: 0, down: 0 }, "input row is not mutated");
  // Vote totals are computed in _lib.js from the vote table only; that file must never read source_score at all.
  const lib = readFileSync(new URL("../functions/_lib.js", import.meta.url), "utf8");
  assert.ok(!/source_score|thread_count/.test(lib), "_lib.js must not touch source numbers");
  // The vote buttons read only up and down.
  const ui = readFileSync(new URL("../public/js/concepts.js", import.meta.url), "utf8");
  assert.ok(!/source_score|thread_count/.test(ui), "concepts.js must not touch source numbers");
});

test("normalizeSignal drops anything it cannot trust", () => {
  assert.equal(normalizeSignal(null), null);
  assert.equal(normalizeSignal({ source: "reddit" }), null, "no number, nothing to show");
  assert.equal(normalizeSignal({ source: "Re ddit", source_score: 3 }), null);
  assert.equal(normalizeSignal({ source: "reddit", source_score: -4, thread_count: 0 }), null);
  assert.equal(normalizeSignal({ source: "reddit", source_score: "25" }), null, "a string is not a score");
  assert.deepEqual(normalizeSignal({ source: "REDDIT", label: " Reddit ", source_score: null, thread_count: 4, captured_at: "2026-12-21T10:00:00Z" }),
    { source: "reddit", label: "Reddit", source_score: null, thread_count: 4, captured_at: "2026-12-21" });
});

test("(b) null source_score falls back to thread_count, or hides cleanly", () => {
  assert.equal(Source.describe({ source: "reddit", source_score: 25, thread_count: 4 }).metric, "25 upvotes");
  assert.equal(Source.describe({ source: "reddit", source_score: null, thread_count: 4 }).text, "Reddit \u00B7 4+ threads");
  assert.equal(Source.describe({ source: "reddit", source_score: null, thread_count: 1 }).metric, "1 thread");
  assert.equal(Source.describe({ source: "reddit", source_score: 0, thread_count: 4 }).metric, "0 upvotes", "a real zero is shown as a real zero");
  assert.equal(Source.describe({ source: "reddit", source_score: null, thread_count: null }), null);
  assert.equal(Source.describe(null), null);
  assert.equal(Source.describe(undefined), null);
  assert.equal(Source.pill(null, doc), null);
  assert.equal(Source.pill({ source: "reddit" }, doc), null);
});

test("(c) badge rendering: Reddit, other sources and unknown sources", () => {
  const r = Source.pill({ source: "reddit", label: "Reddit", source_score: 25, thread_count: 4 }, doc);
  assert.match(r.className, /src-pill src-reddit/);
  assert.equal(r.attrs.role, "img");
  assert.equal(textOf(r), "Reddit\u00B725 upvotes");
  assert.match(r.attrs["aria-label"], /^25 upvotes on the original Reddit thread\. External complaint interest, not MockDrop votes\.$/);
  assert.equal(r.attrs.title, r.attrs["aria-label"]);
  const t = Source.pill({ source: "reddit", source_score: null, thread_count: 4 }, doc);
  assert.match(t.attrs["aria-label"], /^Mentioned in at least 4 public Reddit threads\. External complaint interest, not MockDrop votes\.$/);
  assert.match(Source.pill({ source: "web", label: "Web", thread_count: 3 }, doc).className, /src-slate/);
  assert.match(Source.pill({ source: "x", thread_count: 2 }, doc).className, /src-charcoal/);
  assert.match(Source.pill({ source: "playstore", thread_count: 2 }, doc).className, /src-emerald/);
  const u = Source.pill({ source: "tiktok", label: "TikTok", thread_count: 5 }, doc);
  assert.match(u.className, /src-slate/); assert.equal(textOf(u), "TikTok\u00B75+ posts".replace("posts", "sources"));
  for (const s of [{ source: "reddit", source_score: 25 }, { source: "web", thread_count: 3 }, { source: "tiktok", thread_count: 5 }]) {
    const d = Source.describe(s); assert.ok(!/[\u2013\u2014]/.test(d.text + d.title), "no em or en dash");
  }
});

test("estimate suffix is stripped for display only", () => {
  assert.equal(Source.displayEstimate("Avoids about 90,000 add-ons per month (Estimate)"), "Avoids about 90,000 add-ons per month");
  assert.equal(Source.displayEstimate("One fewer bag per order"), "One fewer bag per order");
  assert.ok(concepts.some((c) => /\(Estimate\)\s*$/.test(c.headline_estimate)), "stored text keeps its (Estimate) suffix");
});

// Recorded only in the owner's own brief ("5+ threads across multiple platforms"), not as a source_summary.
const OWNER_STATED = ["instamart-upfront-cart-breakdown"];

test("content: source_signal is valid, only where it was recorded, and never a made-up score", () => {
  for (const c of concepts) {
    assert.deepEqual(validateSignal(c.source_signal), [], c.slug);
    if (c.source_signal && c.slug === OWNER_STATED[0]) {
      assert.equal(c.source_signal.thread_count, 5, "owner stated 5+ threads across platforms");
      assert.equal(c.source_signal.source_score, null);
    } else if (c.source_signal) {
      assert.ok(c.source_summary, c.slug + " keeps its recorded summary");
      const n = Number((c.source_summary.match(/across (\d+)/) || [])[1]);
      assert.equal(c.source_signal.thread_count, n, c.slug + " thread count matches the recorded summary");
      assert.equal(c.source_signal.source_score, null, c.slug + " has no real score on record");
    }
  }
  assert.ok(!concepts.find((c) => c.slug === "blinkit-bag-option").source_signal, "owner-supplied concepts have no recorded thread count, so no pill");
});

test("pipeline: score only when the feed really gave one", () => {
  assert.equal(parseRedditJson({ data: { children: [{ data: { name: "t3_a", subreddit: "india", title: "Pre-checked add-on at checkout", selftext: "", score: 25 } }] } })[0].score, 25);
  assert.equal(parseRedditJson({ data: { children: [{ data: { name: "t3_b", subreddit: "india", title: "Pre-checked add-on at checkout", selftext: "" } }] } })[0].score, null);
  assert.equal(parseRedditAtom('<feed><entry><category term="a" label="r/a"/><id>t3_q</id><title>Some long enough title here for test</title><content type="html">body</content></entry></feed>')[0].score, null);
  const sn = numberSnippets([{ key: "1", sub: "india", text: "x".repeat(30), score: 25 }, { key: "2", sub: "india", text: "y".repeat(30), score: 80 }, { key: "3", sub: "(web)", text: "z".repeat(30), score: null }]);
  assert.deepEqual(sourceSignal(["S1", "S2"], sn, "2026-12-21"), { source: "reddit", label: "Reddit", source_score: 80, thread_count: 2, captured_at: "2026-12-21" });
  assert.deepEqual(sourceSignal(["S3"], sn, "2026-12-21"), { source: "web", label: "Web", source_score: null, thread_count: 1, captured_at: "2026-12-21" });
  const noScore = numberSnippets([{ key: "1", sub: "india", text: "x".repeat(30), score: null }]);
  assert.equal(sourceSignal(["S1"], noScore, "2026-12-21").source_score, null, "never estimated");
  assert.equal(sourceSignal(["S9"], sn, "2026-12-21"), null);
  assert.ok(validateSignal({ source: "reddit", label: "Reddit", source_score: 3.5, thread_count: 2, captured_at: "2026-12-21" }).length);
});

test("api: concepts carry source_signal separately from votes (needs dev server)", async (t) => {
  let list;
  try { list = await (await fetch((process.env.BASE || "http://localhost:8788") + "/api/concepts")).json(); } catch { return t.skip("dev server not running"); }
  const cred = list.find((c) => c.slug === "cred-due-date-payment-ledger");
  assert.deepEqual(cred.source_signal, { source: "web", label: "Web", source_score: null, thread_count: 3, captured_at: "2026-12-21" });
  assert.equal(typeof cred.up, "number"); assert.equal(cred.up, 0); assert.equal(cred.down, 0);
  assert.equal(list.find((c) => c.slug === "blinkit-bag-option").source_signal, null);
});
