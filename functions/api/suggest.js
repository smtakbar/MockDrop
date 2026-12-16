import { allow, noStore, bump } from "../_lib.js";

// POST { company, description, website } . "website" is a honeypot field that must stay empty.
// company is free text. If it matches a supported product (name or "instamart") the suggestion is linked to it;
// otherwise it is kept with the typed name and no product, for the weekly review.
// Stores only company name and description. No name, email or IP is stored.
// Limit: 5 suggestions per hour per network (hashed IP).
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES = { instamart: "swiggy-instamart", swiggyinstamart: "swiggy-instamart" };

export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let b;
  try { b = await request.json(); } catch { return fail(400, "Invalid request."); }
  b = b || {};
  if (b.website) return Response.json({ ok: true, matched: null }, { headers: noStore }); // bots: pretend success
  const clean = (v) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim() : "");
  const company = clean(b.company);
  const description = typeof b.description === "string" ? b.description.replace(/\r\n/g, "\n").trim() : "";
  if (company.length < 2 || company.length > 60) return fail(400, "Enter the company name (2 to 60 characters).");
  if (description.length < 20 || description.length > 1000) return fail(400, "Describe your feedback in 20 to 1000 characters.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!(await allow(env, "suggest:" + ip, 5, 3600))) return fail(429, "Too many suggestions. Please try again later.");

  const { results } = await env.DB.prepare("SELECT id, slug, name FROM product").all();
  const key = norm(company);
  const hit = results.find((p) => norm(p.name) === key || norm(p.slug) === key || ALIASES[key] === p.slug);
  await env.DB.prepare("INSERT INTO suggestion (product_id, company_name, what, why) VALUES (?, ?, ?, '')")
    .bind(hit ? hit.id : null, hit ? hit.name : company, description).run();
  await bump(env, "suggestion", 0);
  return Response.json({ ok: true, matched: hit ? hit.name : null }, { headers: noStore });
}
