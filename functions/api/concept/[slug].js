import { CONCEPT_SELECT, attachMine, noStore } from "../../_lib.js";

export async function onRequestGet({ env, request, params }) {
  const row = await env.DB.prepare(CONCEPT_SELECT + "WHERE c.slug = ?").bind(params.slug).first();
  if (!row) return Response.json({ error: "not found" }, { status: 404, headers: noStore });
  const [out] = await attachMine(env, [row], request.headers.get("X-Device"));
  return Response.json(out, { headers: noStore });
}
