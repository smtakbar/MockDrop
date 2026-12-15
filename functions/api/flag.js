import { sha256, salt, validDevice, allow, noStore } from "../_lib.js";

export const REASONS = [
  "Looks like an official company design",
  "Contains a logo or trademark",
  "Misleading or wrong estimate",
  "Offensive or other problem",
];

// POST { concept: "<slug>", device, reason: <one of REASONS> }. One flag per device per concept. 5 per hour per network.
export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let b;
  try { b = await request.json(); } catch { return fail(400, "Invalid request."); }
  b = b || {};
  if (typeof b.concept !== "string" || !validDevice(b.device) || !REASONS.includes(b.reason)) return fail(400, "Invalid request.");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!(await allow(env, "flag:" + ip, 5, 3600))) return fail(429, "Too many reports. Please try again later.");
  const c = await env.DB.prepare("SELECT id FROM concept WHERE slug = ? AND hidden = 0").bind(b.concept).first();
  if (!c) return fail(404, "Concept not found.");
  const deviceHash = await sha256(salt(env) + ":dev:" + b.device);
  await env.DB.prepare("INSERT OR IGNORE INTO flag (concept_id, reason, device_hash) VALUES (?, ?, ?)").bind(c.id, b.reason, deviceHash).run();
  return Response.json({ ok: true }, { headers: noStore });
}
