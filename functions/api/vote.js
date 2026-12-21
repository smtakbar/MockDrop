import { ensureSchema } from "../_schema.js";
import { sha256, salt, validDevice, allow, noStore, bump, getConcept } from "../_lib.js";

// POST { concept: "<slug>" | theme: <theme id>, device: "<random id from localStorage>", value: 1 | -1 | 0 }
// value 0 removes the device's vote. One row per (concept, device).
// Limits: 40 vote actions per 10 minutes per network (hashed IP), 20 per 10 minutes per device.
// Honest limit: clearing browser storage creates a new device id and allows a re-vote.
export async function onRequestPost({ env, request }) {
  const fail = (status, error) => Response.json({ error }, { status, headers: noStore });
  let body;
  try { body = await request.json(); } catch { return fail(400, "Invalid request."); }
  const { concept, theme, device, value } = body || {};
  const isTheme = theme !== undefined;
  if ((isTheme ? !Number.isInteger(theme) : typeof concept !== "string") || !validDevice(device) || ![1, -1, 0].includes(value)) {
    return fail(400, "Invalid request.");
  }
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const okIp = await allow(env, "ip:" + ip, 40, 600);
  const okDev = await allow(env, "dev:" + device, 20, 600);
  if (!okIp || !okDev) return fail(429, "Too many votes. Please wait a few minutes.");

  const type = isTheme ? "theme" : "concept";
  const c = isTheme
    ? (await ensureSchema(env), await env.DB.prepare("SELECT id FROM theme WHERE id = ? AND status = 'approved'").bind(theme).first())
    : await getConcept(env, concept);
  if (!c) return fail(404, isTheme ? "Theme not found." : "Concept not found.");

  const deviceHash = await sha256(salt(env) + ":dev:" + device);
  if (value === 0) {
    await env.DB.prepare("DELETE FROM vote WHERE target_type=? AND target_id=? AND device_hash=?")
      .bind(type, c.id, deviceHash).run();
  } else {
    await env.DB.prepare(
      "INSERT INTO vote (target_type, target_id, device_hash, value) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(target_type, target_id, device_hash) DO UPDATE SET value = excluded.value"
    ).bind(type, c.id, deviceHash, value).run();
    await bump(env, "vote", isTheme ? 0 : c.id); // counts vote actions (up or down), not removals
  }
  const t = await env.DB.prepare(
    "SELECT COALESCE(SUM(CASE WHEN value=1 THEN 1 ELSE 0 END),0) AS up, " +
    "COALESCE(SUM(CASE WHEN value=-1 THEN 1 ELSE 0 END),0) AS down " +
    "FROM vote WHERE target_type=? AND target_id=?"
  ).bind(type, c.id).first();
  return Response.json({ up: t.up, down: t.down, mine: value }, { headers: noStore });
}
