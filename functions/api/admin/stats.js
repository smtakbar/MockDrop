import { checkAdmin } from "./_auth.js";
import { allConcepts } from "../../_lib.js";

// GET ?days=14 with Authorization: Bearer <ADMIN_TOKEN>. Daily totals per metric, and per concept for views and votes.
export async function onRequestGet({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  const days = Math.min(Math.max(parseInt(new URL(request.url).searchParams.get("days") || "14", 10) || 14, 1), 90);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    "SELECT day, metric, concept_id, count FROM stat_daily WHERE day >= ? ORDER BY day DESC, metric, concept_id"
  ).bind(since).all();
  const slugs = new Map(allConcepts.map((c) => [c.id, c.slug]));
  const out = results.map((r) => ({ day: r.day, metric: r.metric, concept: slugs.get(r.concept_id) || "(all)", count: r.count }));
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
