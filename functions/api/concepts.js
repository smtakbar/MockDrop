import { CONCEPT_SELECT, attachMine, noStore } from "../_lib.js";

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const product = url.searchParams.get("product");
  const sql = CONCEPT_SELECT + (product ? "WHERE p.slug = ? " : "") +
    "ORDER BY (up - down) DESC, c.id";
  const stmt = env.DB.prepare(sql);
  const { results } = await (product ? stmt.bind(product) : stmt).all();
  const rows = await attachMine(env, results, request.headers.get("X-Device"));
  return Response.json(rows, { headers: noStore });
}
