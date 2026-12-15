import { sha256, salt, validDevice, allow, noStore } from "../_lib.js";

// POST { concept: "<slug>", device: "<random id from localStorage>", value: 1 | -1 | 0 }
// value 0 removes the device's vote. One row per (concept, device).
// Limits: 40 vote actions per 10 minutes per network (hashed IP), 20 per 10 minutes per device.
// Honest limit: clearing browser storage creates a new device id and allows a re-vote.
export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let body;
  try { body = await request.json(); } catch { return fail(400, "Invalid request."); }
  const { concept, device, value } = body || {};
  if (typeof concept !== "string" || !validDevice(device) || ![1, -1, 0].includes(value)) {
    return fail(400, "Invalid request.");
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const okIp = await allow(env, "ip:" + ip, 40, 600);
  const okDev = await allow(env, "dev:" + device, 20, 600);
  if (!okIp || !okDev) return fail(429, "Too many votes. Please wait a few minutes.");

  const c = await env.DB.prepare("SELECT id, status FROM concept WHERE slug = ?").bind(concept).first();
  if (!c) return fail(404, "Concept not found.");

  const deviceHash = await sha256(salt(env) + ":dev:" + device);
  if (value === 0) {
    await env.DB.prepare("DELETE FROM vote WHERE target_type='concept' AND target_id=? AND device_hash=?")
      .bind(c.id, deviceHash).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO vote (target_type, target_id, device_hash, value) VALUES ('concept', ?, ?, ?) " +
      "ON CONFLICT(target_type, target_id, device_hash) DO UPDATE SET value = excluded.value"
    ).bind(c.id, deviceHash, value).run();
  }
  const t = await env.DB.prepare(
    "SELECT COALESCE(SUM(CASE WHEN value=1 THEN 1 ELSE 0 END),0) AS up, " +
    "COALESCE(SUM(CASE WHEN value=-1 THEN 1 ELSE 0 END),0) AS down " +
    "FROM vote WHERE target_type='concept' AND target_id=?"
  ).bind(c.id).first();
  return Response.json({ up: t.up, down: t.down, mine: value }, { headers: noStore });
}
