// Admin routes need the ADMIN_TOKEN secret (Cloudflare Pages secret). If it is not set, admin routes are disabled.
export async function checkAdmin(env, request) {
  if (!env.ADMIN_TOKEN) return Response.json({ error: "Admin disabled." }, { status: 503 });
  const given = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(env.ADMIN_TOKEN)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0 ? null : Response.json({ error: "Unauthorized." }, { status: 401 });
}
