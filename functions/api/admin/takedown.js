import { checkAdmin } from "./_auth.js";

// POST { slug, hidden: true | false } with Authorization: Bearer <ADMIN_TOKEN>.
// hidden:true removes the concept from every public page, API and share route (it is kept in the database).
export async function onRequestPost({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  let b;
  try { b = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  if (!b || typeof b.slug !== "string" || typeof b.hidden !== "boolean") return Response.json({ error: "Invalid request." }, { status: 400 });
  const r = await env.DB.prepare("UPDATE concept SET hidden = ? WHERE slug = ?").bind(b.hidden ? 1 : 0, b.slug).run();
  if (!r.meta.changes) return Response.json({ error: "Concept not found." }, { status: 404 });
  return Response.json({ ok: true, slug: b.slug, hidden: b.hidden }, { headers: { "Cache-Control": "no-store" } });
}
