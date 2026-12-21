import { checkAdmin } from "./_auth.js";
import { ensureSchema } from "../../_schema.js";
import { groupTexts, matchExisting, embed, engineName, tagsFor, draftLabel, ATTACH_EXISTING } from "../../_cluster.js";

// POST (Bearer ADMIN_TOKEN) { product?: "<slug>" }. Groups ungrouped suggestions into DRAFT themes for review.
// Nothing becomes public until a person approves a theme in /admin (label and summary are written by that person).
export async function onRequestPost({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  await ensureSchema(env);
  let body = {};
  try { body = await request.json(); } catch {}
  const only = typeof body.product === "string" ? body.product : null;

  // The product filter is part of the query, so a product-specific run never misses its suggestions because of the row limit.
  const LIMIT = 500;
  const rows = (await env.DB.prepare(
    "SELECT s.id, s.product_id, s.what, p.slug FROM suggestion s JOIN product p ON p.id = s.product_id " +
    "WHERE s.theme_id IS NULL" + (only ? " AND p.slug = ?" : "") + " ORDER BY s.id LIMIT " + LIMIT
  ).bind(...(only ? [only] : [])).all()).results;

  const byProduct = new Map();
  for (const r of rows) { if (!byProduct.has(r.product_id)) byProduct.set(r.product_id, []); byProduct.get(r.product_id).push(r); }

  const summary = { attached: 0, newDrafts: 0, engine: "keywords", engines: {}, products: [], limited: rows.length === LIMIT };
  for (const [productId, items] of byProduct) {
    const slug = items[0].slug;
    const members = (await env.DB.prepare(
      "SELECT s.theme_id, s.what FROM suggestion s JOIN theme t ON t.id = s.theme_id WHERE t.product_id = ? ORDER BY s.id"
    ).bind(productId).all()).results;
    // One embedding request per product covers both the attach step and the new-draft step (null: keywords only).
    const texts = [...members.map((m) => m.what), ...items.map((i) => i.what)];
    const emb = await embed(env, texts);
    summary.engines[slug] = engineName(env, emb);

    // 1. Attach to an existing theme (approved or draft) when clearly the same idea, by keywords or meaning.
    let remaining = items, remainingEmb = emb ? emb.slice(members.length) : null;
    if (members.length) {
      const hits = matchExisting(members.map((m) => m.what), items.map((i) => i.what), emb);
      const stmts = [], left = [], leftEmb = [];
      items.forEach((it, k) => {
        if (hits[k].index >= 0 && hits[k].score >= ATTACH_EXISTING) {
          stmts.push(env.DB.prepare("UPDATE suggestion SET theme_id = ? WHERE id = ?").bind(members[hits[k].index].theme_id, it.id));
          summary.attached++;
        } else { left.push(it); if (emb) leftEmb.push(emb[members.length + k]); }
      });
      if (stmts.length) await env.DB.batch(stmts);
      remaining = left; remainingEmb = emb ? leftEmb : null;
    }
    // 2. Group what is left into new draft themes.
    if (remaining.length) {
      const { groups } = await groupTexts(env, remaining.map((r) => r.what), remainingEmb);
      for (const g of groups) {
        const gt = g.map((i) => remaining[i].what);
        const t = await env.DB.prepare(
          "INSERT INTO theme (product_id, label, summary, status, tags) VALUES (?, ?, '', 'draft', ?)"
        ).bind(productId, draftLabel(gt), tagsFor(gt).join(",")).run();
        const themeId = t.meta.last_row_id;
        await env.DB.batch(g.map((i) => env.DB.prepare("UPDATE suggestion SET theme_id = ? WHERE id = ?").bind(themeId, remaining[i].id)));
        summary.newDrafts++;
      }
    }
    summary.products.push(slug);
  }
  const names = [...new Set(Object.values(summary.engines))];
  summary.engine = names.length === 1 ? names[0] : names.length ? "mixed" : "keywords";
  return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
}
