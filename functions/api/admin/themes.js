import { checkAdmin } from "./_auth.js";
import { ensureSchema } from "../../_schema.js";

const H = { "Cache-Control": "no-store" };

// GET ?status=draft|approved|all (Bearer ADMIN_TOKEN): themes with their suggestion text, for review.
export async function onRequestGet({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  await ensureSchema(env);
  const status = new URL(request.url).searchParams.get("status") || "draft";
  const themes = (await env.DB.prepare(
    "SELECT t.id, t.label, t.summary, t.tags, t.status, p.slug AS product, p.name AS product_name FROM theme t JOIN product p ON p.id = t.product_id " +
    (status === "all" ? "" : "WHERE t.status = ? ") + "ORDER BY t.id"
  ).bind(...(status === "all" ? [] : [status])).all()).results;
  for (const t of themes) {
    t.suggestions = (await env.DB.prepare("SELECT id, company_name, what FROM suggestion WHERE theme_id = ? ORDER BY id").bind(t.id).all()).results;
  }
  return Response.json(themes, { headers: H });
}

// POST { id, action: "approve" | "edit" | "reject", label?, summary?, tags? }
export async function onRequestPost({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  await ensureSchema(env);
  const bad = (m, s = 400) => Response.json({ error: m }, { status: s, headers: H });
  let b;
  try { b = await request.json(); } catch { return bad("Invalid request."); }
  if (!b || !Number.isInteger(b.id) || !["approve", "edit", "reject"].includes(b.action)) return bad("Invalid request.");
  const t = await env.DB.prepare("SELECT id FROM theme WHERE id = ?").bind(b.id).first();
  if (!t) return bad("Theme not found.", 404);

  if (b.action === "reject") {
    await env.DB.batch([
      env.DB.prepare("UPDATE suggestion SET theme_id = NULL WHERE theme_id = ?").bind(b.id),
      env.DB.prepare("DELETE FROM vote WHERE target_type = 'theme' AND target_id = ?").bind(b.id),
      env.DB.prepare("DELETE FROM theme WHERE id = ?").bind(b.id),
    ]);
    return Response.json({ ok: true }, { headers: H });
  }
  const label = typeof b.label === "string" ? b.label.trim() : "";
  const summary = typeof b.summary === "string" ? b.summary.trim() : "";
  if (label.length < 3 || label.length > 80) return bad("Label must be 3 to 80 characters.");
  if (summary.length < 10 || summary.length > 200) return bad("Summary must be 10 to 200 characters.");
  if (/[\u2013\u2014]/.test(label + summary)) return bad("Please avoid em and en dashes.");
  const tags = typeof b.tags === "string" ? b.tags.replace(/[^a-z0-9,\- ]/gi, "").slice(0, 200) : null;
  await env.DB.prepare("UPDATE theme SET label = ?, summary = ?, tags = COALESCE(?, tags), status = CASE WHEN ? = 'approve' THEN 'approved' ELSE status END WHERE id = ?")
    .bind(label, summary, tags, b.action, b.id).run();
  return Response.json({ ok: true }, { headers: H });
}
