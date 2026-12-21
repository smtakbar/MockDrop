// Idempotent schema upgrades applied automatically (no console step). Safe to call on every request path that needs them.
let ready = null;
export function ensureSchema(env) {
  if (!ready) {
    ready = (async () => {
      const cols = (await env.DB.prepare("SELECT name FROM pragma_table_info('theme')").all()).results.map((r) => r.name);
      const add = async (sql) => { try { await env.DB.prepare(sql).run(); } catch (e) { if (!/duplicate column/i.test(String(e))) throw e; } };
      // status: 'draft' themes are proposals visible only in /admin; 'approved' themes are public.
      if (!cols.includes("status")) await add("ALTER TABLE theme ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
      // tags: private keyword tags for the reviewer, never shown publicly.
      if (!cols.includes("tags")) await add("ALTER TABLE theme ADD COLUMN tags TEXT NOT NULL DEFAULT ''");
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}
