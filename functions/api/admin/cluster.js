import { checkAdmin } from "./_auth.js";
import { ensureSchema } from "../../_schema.js";
import { groupTexts, vectorize, cosine, tagsFor, draftLabel, ATTACH_EXISTING } from "../../_cluster.js";

// POST (Bearer ADMIN_TOKEN) { product?: "<slug>" }. Groups ungrouped suggestions into DRAFT themes for review.
// Nothing becomes public until a person approves a theme in /admin (label and summary are written by that person).
export async function onRequestPost({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  await ensureSchema(env);
  let body = {};
  try { body = await request.json(); } catch {}
  const only = typeof body.product === "string" ? body.product : null;

  const rows = (await env.DB.prepare(
    "SELECT s.id, s.product_id, s.what, p.slug FROM suggestion s JOIN product p ON p.id = s.product_id " +
    "WHERE s.theme_id IS NULL ORDER BY s.id LIMIT 500"
  ).all()).results.filter((r) => !only || r.slug === only);

  const byProduct = new Map();
  for (const r of rows) { if (!byProduct.has(r.product_id)) byProduct.set(r.product_id, []); byProduct.get(r.product_id).push(r); }

  const summary = { attached: 0, newDrafts: 0, engine: "keywords", products: [] };
  for (const [productId, items] of byProduct) {
    // 1. Attach to an existing theme (approved or draft) when clearly the same idea.
    const members = (await env.DB.prepare(
      "SELECT s.theme_id, s.what FROM suggestion s JOIN theme t ON t.id = s.theme_id WHERE t.product_id = ?"
    ).bind(productId).all()).results;
    let remaining = items;
    if (members.length) {
      const all = vectorize([...members.map((m) => m.what), ...items.map((i) => i.what)]);
      const stmts = [], left = [];
      items.forEach((it, k) => {
        let best = 0, themeId = null;
        members.forEach((m, mi) => { const s = cosine(all[members.length + k], all[mi]); if (s > best) { best = s; themeId = m.theme_id; } });
        if (themeId && best >= ATTACH_EXISTING) { stmts.push(env.DB.prepare("UPDATE suggestion SET theme_id = ? WHERE id = ?").bind(themeId, it.id)); summary.attached++; }
        else left.push(it);
      });
      if (stmts.length) await env.DB.batch(stmts);
      remaining = left;
    }
    // 2. Group what is left into new draft themes.
    if (!remaining.length) continue;
    const { groups, engine } = await groupTexts(env, remaining.map((r) => r.what));
    summary.engine = engine;
    for (const g of groups) {
      const texts = g.map((i) => remaining[i].what);
      const t = await env.DB.prepare(
        "INSERT INTO theme (product_id, label, summary, status, tags) VALUES (?, ?, '', 'draft', ?)"
      ).bind(productId, draftLabel(texts), tagsFor(texts).join(",")).run();
      const themeId = t.meta.last_row_id;
      await env.DB.batch(g.map((i) => env.DB.prepare("UPDATE suggestion SET theme_id = ? WHERE id = ?").bind(themeId, remaining[i].id)));
      summary.newDrafts++;
    }
    summary.products.push(items[0].slug);
  }
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}
