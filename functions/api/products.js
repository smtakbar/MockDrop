export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare(
    "SELECT slug, name FROM product ORDER BY name"
  ).all();
  return Response.json(results, {
    headers: { "Cache-Control": "public, max-age=60" },
  });
}
