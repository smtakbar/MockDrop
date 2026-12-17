import { listConcepts, noStore } from "../_lib.js";

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const rows = await listConcepts(env, { product: url.searchParams.get("product") || undefined, device: request.headers.get("X-Device") });
  return Response.json(rows, { headers: noStore });
}
