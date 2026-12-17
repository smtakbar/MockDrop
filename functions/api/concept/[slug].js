import { getConcept, noStore } from "../../_lib.js";

export async function onRequestGet({ env, request, params }) {
  const row = await getConcept(env, params.slug, request.headers.get("X-Device"));
  if (!row) return Response.json({ error: "not found" }, { status: 404, headers: noStore });
  return Response.json(row, { headers: noStore });
}
