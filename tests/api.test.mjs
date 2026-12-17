// Run with the dev server up: BASE=http://localhost:8788 ADMIN_TOKEN=... node --test tests/
import test from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:8788";
const ADMIN = process.env.ADMIN_TOKEN;
const run = Math.random().toString(16).slice(2, 10);
const dev = (n) => ("t" + run + String(n).padStart(8, "0")).slice(0, 24);
const post = (path, body, headers = {}) =>
  fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("products and pages", async () => {
  const p = await (await fetch(BASE + "/api/products")).json();
  assert.ok(p.length >= 4 && p.some((x) => x.slug === "flipkart"));
  for (const path of ["/", "/product?p=blinkit", "/product?p=flipkart", "/c/flipkart-obd-pre-otp-checklist", "/concept", "/submit", "/most-wanted", "/about"]) {
    assert.equal((await fetch(BASE + path)).status, 200, path);
  }
});

test("concepts carry status, estimate and assumptions", async () => {
  const list = await (await fetch(BASE + "/api/concepts")).json();
  assert.ok(list.length >= 2);
  for (const c of list) {
    assert.ok(["open", "under_review", "shipped", "archived"].includes(c.status));
    assert.ok(c.headline_estimate && c.estimate_assumptions.length > 20);
  }
});

test("vote: one per device, flip, remove, validation", async () => {
  const slug = "blinkit-bag-option";
  const before = await (await fetch(BASE + "/api/concept/" + slug)).json();
  let r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 1 }, { "CF-Connecting-IP": "198.51.100.1" })).json();
  assert.equal(r.up, before.up + 1);
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 1 }, { "CF-Connecting-IP": "198.51.100.1" })).json();
  assert.equal(r.up, before.up + 1, "same device must not double count");
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: -1 }, { "CF-Connecting-IP": "198.51.100.1" })).json();
  assert.equal(r.up, before.up);
  assert.equal(r.down, before.down + 1);
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 0 }, { "CF-Connecting-IP": "198.51.100.1" })).json();
  assert.equal(r.down, before.down);
  assert.equal((await post("/api/vote", { concept: slug, device: "x", value: 1 })).status, 400);
  assert.equal((await post("/api/vote", { concept: slug, device: dev(1), value: 7 })).status, 400);
  assert.equal((await post("/api/vote", { concept: "nope", device: dev(1), value: 1 }, { "CF-Connecting-IP": "198.51.100.1" })).status, 404);
});

test("vote rate limit per network returns 429", async () => {
  const ip = { "CF-Connecting-IP": "203.0.113." + (Math.floor(Math.random() * 200) + 20) };
  let last = 0;
  for (let i = 0; i < 45; i++) {
    last = (await post("/api/vote", { concept: "blinkit-bag-option", device: dev(100 + i), value: 0 }, ip)).status;
  }
  assert.equal(last, 429);
});

test("suggestion: free-text company, matching, rejection, honeypot", async () => {
  const ip = { "CF-Connecting-IP": "192.0.2." + (Math.floor(Math.random() * 200) + 20) };
  const ok = { company: "Zepto", description: "Show packing progress so I know when it leaves." };
  let r = await post("/api/suggest", ok, ip);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).matched, "Zepto");
  r = await post("/api/suggest", { company: "instamart", description: "Show estimated packing time before I pay." }, ip);
  assert.equal((await r.json()).matched, "Swiggy Instamart");
  r = await post("/api/suggest", { company: "Some Other Co", description: "Please add a dark mode to the app." }, ip);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).matched, null);
  assert.equal((await post("/api/suggest", { company: "Zepto", description: "too short" }, ip)).status, 400);
  assert.equal((await post("/api/suggest", { company: "", description: ok.description }, ip)).status, 400);
  r = await post("/api/suggest", { ...ok, website: "x" }, ip);
  assert.equal((await r.json()).matched, null);
});

test("most wanted is public and hides raw suggestions", async () => {
  const r = await (await fetch(BASE + "/api/most-wanted?product=zepto")).json();
  assert.ok(Array.isArray(r.themes) && Array.isArray(r.concepts));
  assert.ok(!JSON.stringify(r).includes("Show packing progress"));
  assert.equal((await fetch(BASE + "/api/most-wanted?product=nope")).status, 404);
});

test("share route serves Open Graph tags", async () => {
  const html = await (await fetch(BASE + "/c/blinkit-bag-option")).text();
  for (const t of ['property="og:title"', 'property="og:image"', 'name="twitter:card"', "Estimate:"]) assert.ok(html.includes(t), t);
  assert.equal((await fetch(BASE + "/c/does-not-exist")).status, 404);
});

test("flag: valid, invalid, once per device", async () => {
  const ip = { "CF-Connecting-IP": "198.18.0." + (Math.floor(Math.random() * 200) + 20) };
  const reason = "Contains a logo or trademark";
  assert.equal((await post("/api/flag", { concept: "blinkit-bag-option", device: dev(7), reason }, ip)).status, 200);
  assert.equal((await post("/api/flag", { concept: "blinkit-bag-option", device: dev(7), reason }, ip)).status, 200);
  assert.equal((await post("/api/flag", { concept: "blinkit-bag-option", device: dev(7), reason: "free text" }, ip)).status, 400);
  assert.equal((await post("/api/flag", { concept: "nope", device: dev(7), reason }, ip)).status, 404);
});

test("admin: needs token; takedown hides everywhere and can be undone", { skip: !ADMIN && "set ADMIN_TOKEN" }, async () => {
  assert.equal((await post("/api/admin/takedown", { slug: "blinkit-bag-option", hidden: true })).status, 401);
  assert.equal((await post("/api/admin/takedown", { slug: "blinkit-bag-option", hidden: true }, { Authorization: "Bearer wrong" })).status, 401);
  const auth = { Authorization: "Bearer " + ADMIN };
  try {
    assert.equal((await post("/api/admin/takedown", { slug: "blinkit-bag-option", hidden: true }, auth)).status, 200);
    assert.equal((await fetch(BASE + "/api/concept/blinkit-bag-option")).status, 404);
    assert.equal((await fetch(BASE + "/c/blinkit-bag-option")).status, 404);
    const list = await (await fetch(BASE + "/api/concepts?product=blinkit")).json();
    assert.equal(list.length, 0);
    assert.equal((await post("/api/vote", { concept: "blinkit-bag-option", device: dev(9), value: 1 }, { "CF-Connecting-IP": "198.51.100.77" })).status, 404);
    const flags = await (await fetch(BASE + "/api/admin/flags", { headers: auth })).json();
    assert.ok(flags.some((f) => f.slug === "blinkit-bag-option"));
  } finally {
    await post("/api/admin/takedown", { slug: "blinkit-bag-option", hidden: false }, auth);
  }
  assert.equal((await fetch(BASE + "/api/concept/blinkit-bag-option")).status, 200);
});

test("pilot counters: events validated, counted, anonymous", { skip: !ADMIN && "set ADMIN_TOKEN" }, async () => {
  const auth = { Authorization: "Bearer " + ADMIN };
  const ip = { "CF-Connecting-IP": "198.51.100." + (Math.floor(Math.random() * 100) + 120) };
  const total = async (metric) => {
    const rows = await (await fetch(BASE + "/api/admin/stats?days=1", { headers: auth })).json();
    return rows.filter((r) => r.metric === metric).reduce((n, r) => n + r.count, 0);
  };
  assert.equal((await fetch(BASE + "/api/admin/stats")).status, 401);
  const v0 = await total("visit"), w0 = await total("concept_view"), s0 = await total("suggestion"), t0 = await total("vote");
  assert.equal((await post("/api/event", { type: "visit" }, ip)).status, 204);
  assert.equal((await post("/api/event", { type: "concept_view", concept: "blinkit-bag-option" }, ip)).status, 204);
  assert.equal((await post("/api/event", { type: "bogus" }, ip)).status, 400);
  assert.equal((await post("/api/event", { type: "concept_view", concept: "nope" }, ip)).status, 404);
  assert.equal((await post("/api/vote", { concept: "blinkit-bag-option", device: dev(55), value: 1 }, ip)).status, 200);
  await post("/api/vote", { concept: "blinkit-bag-option", device: dev(55), value: 0 }, ip);
  assert.equal((await post("/api/suggest", { company: "Zepto", description: "Counter test change for the pilot counters." }, ip)).status, 200);
  assert.equal(await total("visit"), v0 + 1);
  assert.equal(await total("concept_view"), w0 + 1);
  assert.equal(await total("vote"), t0 + 1, "removal must not count");
  assert.equal(await total("suggestion"), s0 + 1);
  const raw = JSON.stringify(await (await fetch(BASE + "/api/admin/stats", { headers: auth })).json());
  assert.ok(!raw.includes(ip["CF-Connecting-IP"]) && !raw.includes(dev(55)), "no identifiers in stats");
});

test("a company added only in content/products.json works end to end (no database row beforehand)", async () => {
  const ip = { "CF-Connecting-IP": "198.51.100." + (Math.floor(Math.random() * 100) + 20) };
  const slug = "flipkart-obd-pre-otp-checklist";
  let r = await (await post("/api/vote", { concept: slug, device: dev(61), value: 1 }, ip)).json();
  assert.ok(r.up >= 1);
  await post("/api/vote", { concept: slug, device: dev(61), value: 0 }, ip);
  assert.equal((await post("/api/flag", { concept: slug, device: dev(61), reason: "Misleading or wrong estimate" }, ip)).status, 200);
  r = await post("/api/suggest", { company: "flipkart", description: "Let me pick a delivery time slot." }, ip);
  assert.equal((await r.json()).matched, "Flipkart");
  const mw = await (await fetch(BASE + "/api/most-wanted?product=flipkart")).json();
  assert.equal(mw.product.name, "Flipkart");
  assert.ok(mw.concepts.some((c) => c.slug === slug));
  const list = await (await fetch(BASE + "/api/concepts?product=flipkart")).json();
  assert.equal(list.length, 1);
});
