import { checkAdmin } from "./_auth.js";

// GET ?days=14 with Authorization: Bearer <ADMIN_TOKEN>. Daily totals per metric, and per concept for views and votes.
export async function onRequestGet({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  const days = Math.min(Math.max(parseInt(new URL(request.url).searchParams.get("days") || "14", 10) || 14, 1), 90);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const { results } = await env.DB.prepare(
    "SELECT s.day, s.metric, COALESCE(c.slug, '(all)') AS concept, s.count " +
    "FROM stat_daily s LEFT JOIN concept c ON c.id = s.concept_id WHERE s.day >= ? ORDER BY s.day DESC, s.metric, concept"
  ).bind(since).all();
  return Response.json(results, { headers: { "Cache-Control": "no-store" } });
}
