import { allow, noStore, bump } from "../_lib.js";

// POST { product: "<slug>", what, why, website } . "website" is a honeypot field that must stay empty.
// Stores only the two text fields and the product. No name, email or IP is stored.
// Limit: 5 suggestions per hour per network (hashed IP).
export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let b;
  try { b = await request.json(); } catch { return fail(400, "Invalid request."); }
  b = b || {};
  if (b.website) return Response.json({ ok: true }, { headers: noStore }); // bots: pretend success
  const what = typeof b.what === "string" ? b.what.trim() : "";
  const why = typeof b.why === "string" ? b.why.trim() : "";
  if (typeof b.product !== "string") return fail(400, "Choose a product.");
  if (what.length < 10 || what.length > 500) return fail(400, "Describe the change in 10 to 500 characters.");
  if (why.length < 10 || why.length > 500) return fail(400, "Explain why in 10 to 500 characters.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!(await allow(env, "suggest:" + ip, 5, 3600))) return fail(429, "Too many suggestions. Please try again later.");
  const p = await env.DB.prepare("SELECT id FROM product WHERE slug = ?").bind(b.product).first();
  if (!p) return fail(400, "Choose a product.");
  await env.DB.prepare("INSERT INTO suggestion (product_id, what, why) VALUES (?, ?, ?)").bind(p.id, what, why).run();
  await bump(env, "suggestion", 0);
  return Response.json({ ok: true }, { headers: noStore });
}
