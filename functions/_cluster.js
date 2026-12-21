// Pure text grouping helpers (no Cloudflare APIs, so they can be unit tested in Node).
// Engine: keyword matching with TF-IDF cosine similarity. Optional: embeddings from Workers AI if env.AI exists.
const STOP = new Set(("a an the and or but if then so of to in on at for from by with without about into over under again very can could should would will just " +
  "is are was were be been being am do does did done have has had having it its this that these those there here i me my we our you your they their them " +
  "not no yes as than too also more most some any each other such own same only please want need like get got make makes add adds allow lets let see show shows " +
  "app apps option when while what which who whom how why all both few many much one two three").split(" "));

export function tokens(text) {
  return String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => {
    if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
    if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
    if (w.length > 4 && w.endsWith("es")) return w.slice(0, -2);
    if (w.length > 3 && w.endsWith("s")) return w.slice(0, -1);
    return w;
  }).filter((w) => w.length > 2 && !STOP.has(w));
}

export function vectorize(texts) {
  const docs = texts.map((t) => tokens(t));
  const df = new Map();
  for (const d of docs) for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1);
  const N = docs.length;
  return docs.map((d) => {
    const tf = new Map();
    for (const w of d) tf.set(w, (tf.get(w) || 0) + 1);
    const v = new Map();
    let norm = 0;
    for (const [w, c] of tf) { const x = c * (Math.log((N + 1) / (df.get(w) + 1)) + 1); v.set(w, x); norm += x * x; }
    return { v, norm: Math.sqrt(norm) };
  });
}
export function cosine(a, b) {
  if (!a.norm || !b.norm) return 0;
  let dot = 0;
  const [s, l] = a.v.size < b.v.size ? [a.v, b.v] : [b.v, a.v];
  for (const [w, x] of s) { const y = l.get(w); if (y) dot += x * y; }
  return dot / (a.norm * b.norm);
}
export function vecCosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

// Optional: embeddings from Workers AI. Returns null when env.AI is absent or the call fails (caller falls back to keywords).
export async function embed(env, texts) {
  if (!env.AI || !texts.length) return null;
  try {
    const all = [];
    for (let i = 0; i < texts.length; i += 50) { // small batches keep each request modest
      const chunk = texts.slice(i, i + 50);
      const out = await env.AI.run("@cf/baai/bge-small-en-v1.5", { text: chunk });
      if (!out || !Array.isArray(out.data) || out.data.length !== chunk.length) return null;
      all.push(...out.data);
    }
    return all;
  } catch (e) { return null; }
}

export function engineName(env, emb) {
  if (emb) return "keywords + Workers AI embeddings";
  return env && env.AI ? "keywords (Workers AI unavailable)" : "keywords";
}

export const SAME_KEYWORD = 0.3;   // average keyword similarity needed to join a group
export const SAME_EMBED = 0.75;    // embedding cosine counted as "same idea". Measured on Workers AI 2026-12-21: paraphrases 0.78 to 0.92, different ideas 0.39 to 0.69 (6 pairs only)
export const ATTACH_EXISTING = 0.5; // best similarity needed to attach to an existing theme

// items: array of texts. Returns { groups: number[][], engine }.
// emb (optional): embeddings for texts, already fetched by the caller. If omitted they are fetched here.
export async function groupTexts(env, texts, emb) {
  const vecs = vectorize(texts);
  if (emb === undefined) emb = await embed(env, texts);
  const sim = (i, j) => {
    let s = cosine(vecs[i], vecs[j]);
    if (emb) { const e = vecCosine(emb[i], emb[j]); if (e >= SAME_EMBED) s = Math.max(s, e); }
    return s;
  };
  const groups = [];
  for (let i = 0; i < texts.length; i++) {
    let best = -1, bestAvg = 0;
    groups.forEach((g, gi) => {
      const avg = g.reduce((n, j) => n + sim(i, j), 0) / g.length;
      if (avg > bestAvg) { bestAvg = avg; best = gi; }
    });
    if (best >= 0 && bestAvg >= SAME_KEYWORD) groups[best].push(i); else groups.push([i]);
  }
  return { groups, engine: engineName(env, emb) };
}

// For each new text, find the most similar existing text. emb (optional) holds embeddings for [...memberTexts, ...itemTexts].
// Same meaning rule as grouping: keyword cosine, or an embedding cosine at or above SAME_EMBED.
export function matchExisting(memberTexts, itemTexts, emb) {
  const all = vectorize([...memberTexts, ...itemTexts]);
  const m = memberTexts.length;
  return itemTexts.map((_, k) => {
    let best = 0, index = -1;
    for (let mi = 0; mi < m; mi++) {
      let s = cosine(all[m + k], all[mi]);
      if (emb) { const e = vecCosine(emb[m + k], emb[mi]); if (e >= SAME_EMBED) s = Math.max(s, e); }
      if (s > best) { best = s; index = mi; }
    }
    return { index, score: best };
  });
}

// Private reviewer tags (keyword rules). They describe what a complaint talks about, not a finding about any company.
const TAGS = {
  "hidden-fees": /\b(fee|fees|charge|charges|surcharge|gst|tax|taxes|hidden|extra cost|convenience|handling|surge|total price|final price)\b/i,
  "confirmshaming": /\b(guilt|shame|shaming|manipulat|no thanks|dont want to save|don't want to save|pre-?checked|pre-?selected)\b/i,
  "forced-action": /\b(forced|force|mandatory|compulsory|must (sign|create|register|download))\b/i,
  "subscription-trap": /\b(subscription|membership|pass|auto-?renew|renewal|cancel (my )?(plan|membership|subscription)|free trial)\b/i,
  "false-urgency": /\b(hurry|countdown|only \d+ left|limited time|urgent|running out)\b/i,
  "checkout-friction": /\b(checkout|payment|pay|cart|coupon|promo|otp|address)\b/i,
  "delivery": /\b(delivery|deliver|rider|driver|late|delay|pickup|order status)\b/i,
  "refund-support": /\b(refund|support|ticket|dispute|complaint|wallet|cancellation)\b/i,
  "privacy": /\b(privacy|data|permission|tracking|location access)\b/i,
};
export function tagsFor(texts) {
  const joined = texts.join(" \n ");
  return Object.keys(TAGS).filter((t) => TAGS[t].test(joined));
}
export function draftLabel(texts) {
  const score = new Map();
  for (const v of vectorize(texts)) for (const [w, x] of v.v) score.set(w, (score.get(w) || 0) + x);
  return [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w).join(", ") || "untitled";
}
