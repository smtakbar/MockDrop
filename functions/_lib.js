// Shared helpers. No personal data is stored: IPs and device ids are salted and hashed.
export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function salt(env) {
  return env.VOTE_SALT || "dev-only-salt-set-VOTE_SALT-in-production";
}
export function validDevice(id) {
  return typeof id === "string" && /^[A-Za-z0-9-]{16,64}$/.test(id);
}
export async function allow(env, key, limit, windowSeconds) {
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const keyHash = await sha256(salt(env) + ":" + key);
  await env.DB.prepare(
    "INSERT INTO rate_limit (key_hash, window_start, count) VALUES (?, ?, 1) " +
    "ON CONFLICT(key_hash, window_start) DO UPDATE SET count = count + 1"
  ).bind(keyHash, window).run();
  const row = await env.DB.prepare(
    "SELECT count FROM rate_limit WHERE key_hash = ? AND window_start = ?"
  ).bind(keyHash, window).first();
  // Tidy old windows occasionally.
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM rate_limit WHERE window_start < ?").bind(window - 2).run();
  }
  return row.count <= limit;
}
export const CONCEPT_SELECT =
  "SELECT c.id, c.slug, c.title, c.description, c.before_image_path, c.after_image_path, " +
  "c.headline_estimate, c.estimate_assumptions, c.status, p.slug AS product_slug, p.name AS product_name, " +
  "COALESCE((SELECT SUM(CASE WHEN v.value=1 THEN 1 ELSE 0 END) FROM vote v WHERE v.target_type='concept' AND v.target_id=c.id),0) AS up, " +
  "COALESCE((SELECT SUM(CASE WHEN v.value=-1 THEN 1 ELSE 0 END) FROM vote v WHERE v.target_type='concept' AND v.target_id=c.id),0) AS down " +
  "FROM concept c JOIN product p ON p.id = c.product_id WHERE c.hidden = 0 ";

export async function attachMine(env, rows, deviceId) {
  if (!validDevice(deviceId)) return rows;
  const hash = await sha256(salt(env) + ":dev:" + deviceId);
  const { results } = await env.DB.prepare(
    "SELECT target_id, value FROM vote WHERE target_type='concept' AND device_hash = ?"
  ).bind(hash).all();
  const mine = new Map(results.map((r) => [r.target_id, r.value]));
  return rows.map((r) => ({ ...r, mine: mine.get(r.id) || 0 }));
}
export const noStore = { "Cache-Control": "no-store" };

// Anonymous daily counter. No identifiers are stored: only (day, metric, concept) and a count.
export async function bump(env, metric, conceptId = 0) {
  const day = new Date().toISOString().slice(0, 10);
  await env.DB.prepare(
    "INSERT INTO stat_daily (day, metric, concept_id, count) VALUES (?, ?, ?, 1) " +
    "ON CONFLICT(day, metric, concept_id) DO UPDATE SET count = count + 1"
  ).bind(day, metric, conceptId).run();
}
