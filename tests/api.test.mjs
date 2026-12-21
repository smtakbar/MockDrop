// Run with the dev server up: BASE=http://localhost:8788 ADMIN_TOKEN=... node --test tests/
import test from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:8788";
const ADMIN = process.env.ADMIN_TOKEN;
const run = Math.random().toString(16).slice(2, 10);
const dev = (n) => ("t" + run + String(n).padStart(8, "0")).slice(0, 24);
// A random address from a large range, so rate-limit rows left by earlier runs cannot collide with this run.
const freshIp = () => "10." + [1, 2, 3].map(() => Math.floor(Math.random() * 250) + 1).join(".");
const post = (path, body, headers = {}) =>
  fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

test("products and pages", async () => {
  const p = await (await fetch(BASE + "/api/products")).json();
  assert.ok(p.length >= 4 && p.some((x) => x.slug === "flipkart"));
  for (const path of ["/", "/product?p=blinkit", "/product?p=flipkart", "/c/flipkart-obd-pre-otp-checklist", "/concept", "/submit", "/most-wanted", "/about"]) {
    assert.equal((await fetch(BASE + path)).status, 200, path);
  }
});

test("unknown addresses return a real 404", async () => {
  assert.equal((await fetch(BASE + "/no-such-page-" + run)).status, 404);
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
  const vip = { "CF-Connecting-IP": freshIp() };
  const slug = "blinkit-bag-option";
  const before = await (await fetch(BASE + "/api/concept/" + slug)).json();
  let r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 1 }, vip)).json();
  assert.equal(r.up, before.up + 1);
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 1 }, vip)).json();
  assert.equal(r.up, before.up + 1, "same device must not double count");
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: -1 }, vip)).json();
  assert.equal(r.up, before.up);
  assert.equal(r.down, before.down + 1);
  r = await (await post("/api/vote", { concept: slug, device: dev(1), value: 0 }, vip)).json();
  assert.equal(r.down, before.down);
  assert.equal((await post("/api/vote", { concept: slug, device: "x", value: 1 })).status, 400);
  assert.equal((await post("/api/vote", { concept: slug, device: dev(1), value: 7 })).status, 400);
  assert.equal((await post("/api/vote", { concept: "nope", device: dev(1), value: 1 }, vip)).status, 404);
});

test("vote rate limit per network returns 429", async () => {
  const ip = { "CF-Connecting-IP": freshIp() };
  let last = 0;
  for (let i = 0; i < 45; i++) {
    last = (await post("/api/vote", { concept: "blinkit-bag-option", device: dev(100 + i), value: 0 }, ip)).status;
  }
  assert.equal(last, 429);
});

test("suggestion: free-text company, matching, rejection, honeypot", async () => {
  const ip = { "CF-Connecting-IP": freshIp() };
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
  const ip = { "CF-Connecting-IP": freshIp() };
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
    assert.equal((await post("/api/vote", { concept: "blinkit-bag-option", device: dev(9), value: 1 }, { "CF-Connecting-IP": freshIp() })).status, 404);
    const flags = await (await fetch(BASE + "/api/admin/flags", { headers: auth })).json();
    assert.ok(flags.some((f) => f.slug === "blinkit-bag-option"));
  } finally {
    await post("/api/admin/takedown", { slug: "blinkit-bag-option", hidden: false }, auth);
  }
  assert.equal((await fetch(BASE + "/api/concept/blinkit-bag-option")).status, 200);
});

test("pilot counters: events validated, counted, anonymous", { skip: !ADMIN && "set ADMIN_TOKEN" }, async () => {
  const auth = { Authorization: "Bearer " + ADMIN };
  const ip = { "CF-Connecting-IP": freshIp() };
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
  const ip = { "CF-Connecting-IP": freshIp() };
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

test("grouping: drafts are private until approved; reject ungroups; sliders data present", { skip: !ADMIN && "set ADMIN_TOKEN" }, async () => {
  const auth = { Authorization: "Bearer " + ADMIN };
  const mk = async (text) => (await post("/api/suggest", { company: "Zepto", description: text }, { "CF-Connecting-IP": freshIp() })).status;
  // Random made-up words per run, so themes left behind by earlier runs can never match these.
  const rw = () => Math.random().toString(36).slice(2, 9) + "q";
  const [x1, x2, x3, x4, y1, y2, y3, y4] = Array.from({ length: 8 }, rw);
  assert.equal(await mk(`Add ${x1} ${x2} ${x3} ${x4} to every delivery alert`), 200);
  assert.equal(await mk(`Please play ${x1} ${x2} ${x3} ${x4} in the delivery alert`), 200);
  assert.equal(await mk(`Mascot wording ${y1} ${y2} ${y3} ${y4} confuses everybody completely`), 200);
  assert.equal((await post("/api/admin/cluster", {})).status, 401);
  const run = await (await post("/api/admin/cluster", {}, auth)).json();
  assert.ok(run.newDrafts >= 2 && run.engine);
  const drafts = await (await fetch(BASE + "/api/admin/themes?status=draft", { headers: auth })).json();
  const xy = drafts.find((t) => t.suggestions.filter((s) => s.what.includes(x1)).length >= 2);
  const qk = drafts.find((t) => t.suggestions.some((s) => s.what.includes(y1)));
  assert.ok(xy && qk && xy.id !== qk.id, "similar together, different apart");
  assert.ok(Array.isArray(xy.suggestions) && xy.product === "zepto");
  // not public yet
  const mw = await (await fetch(BASE + "/api/most-wanted?product=zepto")).json();
  assert.ok(!mw.themes.some((t) => t.id === xy.id), "draft not public");
  assert.ok(!JSON.stringify(mw).includes(x1));
  assert.equal((await post("/api/vote", { theme: xy.id, device: dev(71), value: 1 }, { "CF-Connecting-IP": freshIp() })).status, 404, "draft themes cannot be voted on");
  // approval needs a proper label and summary
  assert.equal((await post("/api/admin/themes", { id: xy.id, action: "approve", label: "x", summary: "short" }, auth)).status, 400);
  assert.equal((await post("/api/admin/themes", { id: xy.id, action: "approve", label: "Delivery alert sounds", summary: "Riders and customers want a distinct sound for delivery alerts." }, auth)).status, 200);
  const after = await (await fetch(BASE + "/api/most-wanted?product=zepto")).json();
  const pub = after.themes.find((t) => t.id === xy.id);
  assert.ok(pub && pub.label === "Delivery alert sounds" && pub.suggestions >= 2);
  assert.ok(!JSON.stringify(after).includes(x1), "raw suggestion text is never public");
  assert.equal((await post("/api/vote", { theme: xy.id, device: dev(71), value: 1 }, { "CF-Connecting-IP": freshIp() })).status, 200);
  // reject sends suggestions back to ungrouped
  assert.equal((await post("/api/admin/themes", { id: qk.id, action: "reject" }, auth)).status, 200);
  const again = await (await fetch(BASE + "/api/admin/themes?status=draft", { headers: auth })).json();
  assert.ok(!again.some((t) => t.id === qk.id));
  // a later run attaches a new similar suggestion to the approved theme
  assert.equal(await mk(`Also add ${x1} ${x2} ${x3} ${x4} please`), 200);
  const run2 = await (await post("/api/admin/cluster", {}, auth)).json();
  assert.ok(run2.attached >= 1, "attached to existing theme");
});

test("concept data includes what-if models", async () => {
  const list = await (await fetch(BASE + "/api/concepts")).json();
  const withModel = list.filter((c) => c.model);
  assert.ok(withModel.length >= 5);
  for (const c of withModel) assert.ok(c.model.inputs.length >= 2 && c.model.base_result > 0);
});

test("cluster: product filter is applied in the query, engines are reported per product", { skip: !ADMIN && "set ADMIN_TOKEN" }, async () => {
  const auth = { Authorization: "Bearer " + ADMIN };
  const rw = () => Math.random().toString(36).slice(2, 9) + "q";
  const [z1, z2, z3, b1, b2, b3] = Array.from({ length: 6 }, rw);
  const mk = async (company, text) => (await post("/api/suggest", { company, description: text }, { "CF-Connecting-IP": freshIp() })).status;
  assert.equal(await mk("Zepto", `Add ${z1} ${z2} ${z3} to the order screen please`), 200);
  assert.equal(await mk("Blinkit", `Add ${b1} ${b2} ${b3} to the order screen please`), 200);
  const run = await (await post("/api/admin/cluster", { product: "zepto" }, auth)).json();
  assert.deepEqual(Object.keys(run.engines), ["zepto"]);
  assert.ok(run.engine && run.limited === false);
  let drafts = await (await fetch(BASE + "/api/admin/themes?status=draft", { headers: auth })).json();
  assert.ok(drafts.some((t) => t.suggestions.some((x) => x.what.includes(z1))), "zepto suggestion grouped");
  assert.ok(!drafts.some((t) => t.suggestions.some((x) => x.what.includes(b1))), "blinkit suggestion untouched by a zepto run");
  const run2 = await (await post("/api/admin/cluster", { product: "blinkit" }, auth)).json();
  assert.ok(run2.engines.blinkit);
  drafts = await (await fetch(BASE + "/api/admin/themes?status=draft", { headers: auth })).json();
  assert.ok(drafts.some((t) => t.suggestions.some((x) => x.what.includes(b1))), "blinkit suggestion grouped by its own run");
  const none = await (await post("/api/admin/cluster", { product: "no-such-product" }, auth)).json();
  assert.equal(none.newDrafts, 0);
  assert.deepEqual(none.products, []);
});
