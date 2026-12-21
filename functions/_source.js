// External source signal ("Reddit 25 upvotes", "Web 3 articles"). It is shown beside a concept and is NEVER added to
// MockDrop's own vote totals. Pure functions, no imports, so they can be unit tested in Node.

// Returns a clean { source, label, source_score, thread_count, captured_at } or null. Anything odd is dropped, never guessed.
export function normalizeSignal(raw) {
  if (!raw || typeof raw !== "object") return null;
  const source = typeof raw.source === "string" ? raw.source.trim().toLowerCase().slice(0, 30) : "";
  if (!/^[a-z0-9-]+$/.test(source)) return null;
  const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 30) : null;
  const score = Number.isInteger(raw.source_score) && raw.source_score >= 0 ? raw.source_score : null;
  const threads = Number.isInteger(raw.thread_count) && raw.thread_count >= 1 ? raw.thread_count : null;
  if (score === null && threads === null) return null; // nothing honest to show
  const at = typeof raw.captured_at === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw.captured_at) ? raw.captured_at.slice(0, 10) : null;
  return { source, label, source_score: score, thread_count: threads, captured_at: at };
}

// Adds source_signal to a concept row. Leaves up and down exactly as they were.
export function attachSignal(row, concept) {
  return { ...row, source_signal: normalizeSignal(concept && concept.source_signal) };
}
