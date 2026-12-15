import { checkAdmin } from "./_auth.js";

// GET with Authorization: Bearer <ADMIN_TOKEN>. Lists flag counts per concept (including hidden ones).
export async function onRequestGet({ env, request }) {
  const denied = await checkAdmin(env, request);
  if (denied) return denied;
  const { results } = await env.DB.prepare(
    "SELECT c.slug, c.title, c.hidden, f.reason, COUNT(*) AS n FROM flag f JOIN concept c ON c.id=f.concept_id " +
    "GROUP BY c.id, f.reason ORDER BY c.hidden, n DESC"
  ).all();
  return Response.json(results, { headers: { "Cache-Control": "no-store" } });
}
