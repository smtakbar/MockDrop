import { allConcepts, allProducts, noStore, sha256, salt, validDevice } from "../_lib.js";
import { ensureSchema } from "../_schema.js";

// GET /api/most-wanted?product=slug . Public, read only. Raw suggestion text is never returned.
export async function onRequestGet({ env, request }) {
  await ensureSchema(env);
  const slug = new URL(request.url).searchParams.get("product");
  const prod = allProducts.find((x) => x.slug === slug);
  const row = prod && await env.DB.prepare("SELECT id FROM product WHERE slug = ?").bind(slug).first();
  const p = prod && { id: row ? row.id : 0, slug: prod.slug, name: prod.name }; // id 0: no database row yet, so no themes or suggestions
  if (!p) return Response.json({ error: "not found" }, { status: 404, headers: noStore });
  const W = "datetime('now','-7 days')";
  const hidden = new Set((await env.DB.prepare("SELECT id FROM concept WHERE hidden = 1").all()).results.map((r) => r.id));
  const votes = new Map((await env.DB.prepare(
    "SELECT target_id, SUM(CASE WHEN value=1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN value=-1 THEN 1 ELSE 0 END) AS down, " +
    "SUM(CASE WHEN value=1 AND created_at >= " + W + " THEN 1 ELSE 0 END) AS week_up " +
    "FROM vote WHERE target_type='concept' GROUP BY target_id"
  ).all()).results.map((r) => [r.target_id, r]));
  const concepts = { results: allConcepts.filter((c) => c.product === p.slug && !hidden.has(c.id)).map((c) => {
    const v = votes.get(c.id) || {};
    return { slug: c.slug, title: c.title, status: c.status, up: v.up || 0, down: v.down || 0, week_up: v.week_up || 0 };
  }).sort((x, y) => (y.up - y.down) - (x.up - x.down)) };
  const themes = await env.DB.prepare(
    "SELECT t.id, t.label, t.summary, " +
    "(SELECT COUNT(*) FROM suggestion s WHERE s.theme_id=t.id) AS suggestions, " +
    "(SELECT COUNT(*) FROM suggestion s WHERE s.theme_id=t.id AND s.created_at >= " + W + ") AS week_suggestions, " +
    "COALESCE((SELECT SUM(CASE WHEN v.value=1 THEN 1 ELSE 0 END) FROM vote v WHERE v.target_type='theme' AND v.target_id=t.id),0) AS up, " +
    "COALESCE((SELECT SUM(CASE WHEN v.value=-1 THEN 1 ELSE 0 END) FROM vote v WHERE v.target_type='theme' AND v.target_id=t.id),0) AS down " +
    "FROM theme t WHERE t.product_id=? AND t.status='approved' ORDER BY (suggestions + up - down) DESC, t.id"
  ).bind(p.id).all();
  const ungrouped = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM suggestion WHERE product_id=? AND (theme_id IS NULL OR theme_id IN (SELECT id FROM theme WHERE status='draft'))"
  ).bind(p.id).first();

  let themeRows = themes.results;
  const dev = request.headers.get("X-Device");
  if (validDevice(dev)) {
    const hash = await sha256(salt(env) + ":dev:" + dev);
    const { results } = await env.DB.prepare(
      "SELECT target_id, value FROM vote WHERE target_type='theme' AND device_hash=?"
    ).bind(hash).all();
    const m = new Map(results.map((r) => [r.target_id, r.value]));
    themeRows = themeRows.map((t) => ({ ...t, mine: m.get(t.id) || 0 }));
  }
  return Response.json(
    { product: p, concepts: concepts.results, themes: themeRows, ungrouped: ungrouped.n },
    { headers: noStore }
  );
}
