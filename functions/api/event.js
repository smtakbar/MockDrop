import { allow, bump, noStore } from "../_lib.js";

// POST { type: "visit" | "concept_view", concept?: "<slug>" }. Anonymous daily counters only.
// Nothing identifying is stored. The page sends each event at most once per browser tab session.
// Limit: 120 events per 10 minutes per network (hashed IP).
export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let b;
  try { b = await request.json(); } catch { return fail(400, "Invalid request."); }
  b = b || {};
  if (b.type !== "visit" && b.type !== "concept_view") return fail(400, "Invalid request.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!(await allow(env, "event:" + ip, 120, 600))) return fail(429, "Too many requests.");
  let conceptId = 0;
  if (b.type === "concept_view") {
    if (typeof b.concept !== "string") return fail(400, "Invalid request.");
    const c = await env.DB.prepare("SELECT id FROM concept WHERE slug = ? AND hidden = 0").bind(b.concept).first();
    if (!c) return fail(404, "Concept not found.");
    conceptId = c.id;
  }
  await bump(env, b.type, conceptId);
  return new Response(null, { status: 204, headers: noStore });
}
