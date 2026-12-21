// Shared helpers. No personal data is stored: IPs and device ids are salted and hashed.
export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function salt(env) {
  return env.VOTE_SALT || "dev-only-salt-set-VOTE_SALT-in-production";
}
export function validDevice(id) {
  return typeof id === "string" && /^[A-Za-z0-9-]{16,64}$/.test(id);
}
export async function allow(env, key, limit, windowSeconds) {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const keyHash = await sha256(salt(env) + ":" + key);
  await env.DB.prepare(
    "INSERT INTO rate_limit (key_hash, window_start, count) VALUES (?, ?, 1) " +
    "ON CONFLICT(key_hash, window_start) DO UPDATE SET count = count + 1"
  ).bind(keyHash, window).run();
  const row = await env.DB.prepare(
    "SELECT count FROM rate_limit WHERE key_hash = ? AND window_start = ?"
  ).bind(keyHash, window).first();
  // Tidy old windows occasionally.
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM rate_limit WHERE window_start < ?").bind(window - 2).run();
  }
  return row.count <= limit;
}
// Concepts come from content/concepts.json (bundled into the functions). The database holds only
// votes, flags, hidden state and counters, all keyed by the concept id in that file.
import CONCEPTS from "../content/concepts.json";
import PRODUCTS from "../content/products.json";
import { attachSignal } from "./_source.js";
export const allConcepts = CONCEPTS;
export const allProducts = PRODUCTS;

// A product row in the database is needed only for links from themes, suggestions and reports.
// It is created automatically from content/products.json the first time it is needed.
export async function ensureProduct(env, slug) {
  const p = PRODUCTS.find((x) => x.slug === slug);
  if (!p) return null;
  await env.DB.prepare("INSERT OR IGNORE INTO product (slug, name) VALUES (?, ?)").bind(p.slug, p.name).run();
  const row = await env.DB.prepare("SELECT id FROM product WHERE slug = ?").bind(slug).first();
  return row ? row.id : null;
}

export async function listConcepts(env, { product, slug, device } = {}) {
  const hidden = new Set((await env.DB.prepare("SELECT id FROM concept WHERE hidden = 1").all()).results.map((r) => r.id));
  const products = new Map(PRODUCTS.map((p) => [p.slug, p.name]));
  const votes = new Map((await env.DB.prepare(
    "SELECT target_id, SUM(CASE WHEN value=1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN value=-1 THEN 1 ELSE 0 END) AS down " +
    "FROM vote WHERE target_type='concept' GROUP BY target_id"
  ).all()).results.map((r) => [r.target_id, r]));
  let rows = CONCEPTS
    .filter((c) => !hidden.has(c.id) && products.has(c.product) && (!product || c.product === product) && (!slug || c.slug === slug))
    .map((c) => {
      const v = votes.get(c.id);
      return attachSignal({
        id: c.id, slug: c.slug, title: c.title, description: c.description,
        before_image_path: null, after_image_path: c.image,
        headline_estimate: c.headline_estimate, estimate_assumptions: c.assumptions.join("\n"), status: c.status,
        product_slug: c.product, product_name: products.get(c.product), model: c.model || null,
        up: v ? v.up : 0, down: v ? v.down : 0,
      }, c);
    });
  rows = await attachMine(env, rows, device);
  rows.sort((x, y) => (y.up - y.down) - (x.up - x.down) || x.id - y.id);
  return rows;
}
export async function getConcept(env, slug, device) {
  return (await listConcepts(env, { slug, device }))[0] || null;
}

// A small row in the concept table is needed only so reports (flag) and takedown (hidden) can point at the concept.
// It is created automatically the first time one of those is used. No console step.
export async function ensureConcept(env, id) {
  const c = CONCEPTS.find((x) => x.id === id);
  if (!c) return false;
  const have = await env.DB.prepare("SELECT id FROM concept WHERE id = ?").bind(id).first();
  if (have) return true;
  await ensureProduct(env, c.product);
  await env.DB.prepare(
    "INSERT INTO concept (id, slug, product_id, title, description, headline_estimate, estimate_assumptions, status) " +
    "SELECT ?, ?, p.id, ?, ?, ?, ?, ? FROM product p WHERE p.slug = ?"
  ).bind(c.id, c.slug, c.title, c.description, c.headline_estimate, c.assumptions.join("\n"), c.status, c.product).run();
  return true;
}

export async function attachMine(env, rows, deviceId) {
  if (!validDevice(deviceId)) return rows;
  const hash = await sha256(salt(env) + ":dev:" + deviceId);
  const { results } = await env.DB.prepare(
    "SELECT target_id, value FROM vote WHERE target_type='concept' AND device_hash = ?"
  ).bind(hash).all();
  const mine = new Map(results.map((r) => [r.target_id, r.value]));
  return rows.map((r) => ({ ...r, mine: mine.get(r.id) || 0 }));
}
export const noStore = { "Cache-Control": "no-store" };

// Anonymous daily counter. No identifiers are stored: only (day, metric, concept) and a count.
export async function bump(env, metric, conceptId = 0) {
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(
    "INSERT INTO stat_daily (day, metric, concept_id, count) VALUES (?, ?, ?, 1) " +
    "ON CONFLICT(day, metric, concept_id) DO UPDATE SET count = count + 1"
  ).bind(day, metric, conceptId).run();
}
