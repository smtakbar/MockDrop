import { checkAdmin } from "./_auth.js";
import { allConcepts, ensureConcept } from "../../_lib.js";

// POST { slug, hidden: true | false } with Authorization: Bearer <ADMIN_TOKEN>.
// hidden:true removes the concept from every public page, API and share route (it is kept in the database).
export async function onRequestPost({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  let b;
  try { b = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  if (!b || typeof b.slug !== "string" || typeof b.hidden !== "boolean") return Response.json({ error: "Invalid request." }, { status: 400 });
  const c = allConcepts.find((x) => x.slug === b.slug);
  if (!c) return Response.json({ error: "Concept not found." }, { status: 404 });
  await ensureConcept(env, c.id);
  await env.DB.prepare("UPDATE concept SET hidden = ? WHERE id = ?").bind(b.hidden ? 1 : 0, c.id).run();
  return Response.json({ ok: true, slug: b.slug, hidden: b.hidden }, { headers: { "Cache-Control": "no-store" } });
}
