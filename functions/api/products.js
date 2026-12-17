import { allProducts } from "../_lib.js";

// Products come from content/products.json. Adding a company is an edit to that file plus a push.
export async function onRequestGet() {
  const list = [...allProducts].sort((a, b) => a.name.localeCompare(b.name));
  return Response.json(list, { headers: { "Cache-Control": "public, max-age=60" } });
}
