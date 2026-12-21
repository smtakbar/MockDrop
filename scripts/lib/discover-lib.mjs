// Pure helpers for the discovery pipeline: text cleaning, validators, duplicate filter, Reddit feed parsing.
// No network and no browser in here, so everything can be unit tested.

// ---------- text cleaning ----------
// Em and en dashes are never allowed in MockDrop text. Replace, never keep.
export function sanitizeDashes(s) {
  if (typeof s !== "string") return s;
  return s
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2")
    .replace(/\s+[\u2013\u2014]\s*|[\u2013\u2014]\s+/g, ", ")
    .replace(/[\u2013\u2014]/g, "-");
}
export function deepSanitize(v) {
  if (typeof v === "string") return sanitizeDashes(v).replace(/\s+/g, " ").trim();
  if (Array.isArray(v)) return v.map(deepSanitize);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deepSanitize(x)]));
  return v;
}
export const hasDash = (s) => /[\u2013\u2014]/.test(s);

// Remove anything that could identify a person before text goes to a model.
export function scrubSnippet(s) {
  return String(s || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\bwww\.\S+/gi, " ")
    .replace(/\/?\bu\/[A-Za-z0-9_-]+/g, " ")
    .replace(/@[A-Za-z0-9_.]{2,}/g, " ")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, " ")
    .replace(/\b\d{10,}\b/g, " ")
    .replace(/submitted by.*$/i, " ")
    .replace(/\[(link|comments)\]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const decode = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const tag = (xml, name) => { const m = xml.match(new RegExp("<" + name + "[^>]*>([\\s\\S]*?)</" + name + ">")); return m ? m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "") : ""; };

// Parses a Reddit Atom feed into [{key, sub, text}]. Author, links and ids are dropped; `key` is only used to count distinct threads.
export function parseRedditAtom(xml) {
  const out = [];
  for (const entry of String(xml).split(/<entry[\s>]/).slice(1)) {
    if (/<author>[\s\S]*?AutoModerator/i.test(entry)) continue;
    const title = decode(tag(entry, "title"));
    const html = decode(tag(entry, "content")).replace(/<[^>]+>/g, " ");
    const label = (entry.match(/<category[^>]*label="([^"]+)"/) || [])[1] || "";
    const key = tag(entry, "id");
    const text = scrubSnippet(decode(title + ". " + html)).slice(0, 380);
    if (text.length < 25 || !key) continue;
    out.push({ key, sub: label.replace(/^\/?r\//, "") || "reddit", text, score: null }); // the Atom feed has no score
  }
  return out;
}

// Parses a Google News RSS search feed into the same shape. Source names, links and ids are dropped.
export function parseNewsRss(xml) {
  const out = [];
  for (const item of String(xml).split(/<item[\s>]/).slice(1)) {
    const title = decode(tag(item, "title")).replace(/\s+-\s+[^-]{2,40}$/, "");
    let desc = decode(decode(tag(item, "description"))).replace(/<[^>]+>/g, " ");
    desc = scrubSnippet(desc);
    const t = scrubSnippet(title);
    const text = (desc && !desc.toLowerCase().startsWith(t.toLowerCase().slice(0, 30)) ? t + ". " + desc : t).slice(0, 380);
    const key = tag(item, "guid") || title;
    if (text.length >= 25 && key) out.push({ key, sub: "(web)", text, score: null });
  }
  return out;
}

// Parses Reddit listing JSON (/r/x/top.json or search.json) into the same shape as parseRedditAtom.
export function parseRedditJson(data) {
  const out = [];
  for (const ch of (data && data.data && data.data.children) || []) {
    const d = ch && ch.data; if (!d || d.author === "AutoModerator" || !d.name) continue;
    const text = scrubSnippet((d.title || "") + ". " + (d.selftext || "")).slice(0, 380);
    const score = Number.isInteger(d.score) && d.score >= 0 ? d.score : null; // only a real number the feed gave us
    if (text.length >= 25) out.push({ key: d.name, sub: d.subreddit || "reddit", text, score });
  }
  return out;
}

const UX_WORDS = /\b(fee|fees|charge|charges|checkout|cart|toggle|pre-?checked|auto-?renew|subscription|pass|cancel|cancellation|refund|otp|hidden|opt[- ]?(in|out)|surge|convenience|handling|platform fee|tip|donat|insurance|add-?on|button|screen|notification|app)\b/i;
export function relevant(snips) { return snips.filter((s) => UX_WORDS.test(s.text)); }

// Assigns stable ids S1..Sn and keeps only one snippet per thread.
export function numberSnippets(snips, cap = 120) {
  const seen = new Set(), res = [];
  for (const s of snips) {
    if (seen.has(s.key)) continue;
    seen.add(s.key);
    res.push({ id: "S" + (res.length + 1), sub: s.sub, text: s.text, score: Number.isInteger(s.score) ? s.score : null });
    if (res.length >= cap) break;
  }
  return res;
}

// Keeps the "Calculation:" line plus up to two other assumption lines, in order, so a chatty model answer
// is trimmed instead of rejected. Empty and duplicate lines are dropped.
export function normalizeAssumptions(lines) {
  const seen = new Set(), clean = [];
  for (const l of Array.isArray(lines) ? lines : []) { const t = String(l).trim(); if (t && !seen.has(t)) { seen.add(t); clean.push(t); } }
  const calc = clean.find((l) => /^calculation\s*:/i.test(l));
  const others = clean.filter((l) => l !== calc).slice(0, calc ? 2 : 3);
  return calc ? [...others, calc] : others;
}

// Accepts ["S1"], ["s 2"], [3], "S4, S5" and returns ["S1","S2",...] so small formatting slips do not drop real evidence.
export function normalizeIds(v) {
  const list = Array.isArray(v) ? v : v == null ? [] : [v];
  const ids = [];
  for (const x of list) for (const m of String(x).matchAll(/S?\s*(\d+)/gi)) ids.push("S" + m[1]);
  return [...new Set(ids)];
}

// "Mentioned across 4 threads in r/a, r/b" computed from real snippet ids, never taken from the model.
export function sourceSummary(ids, snippets) {
  const by = new Map(snippets.map((s) => [s.id, s]));
  const subs = new Map();
  let n = 0;
  for (const id of new Set(ids)) { const s = by.get(id); if (!s) continue; n++; subs.set(s.sub, (subs.get(s.sub) || 0) + 1); }
  if (!n) return { threads: 0, text: "" };
  const parts = [...subs.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => (k === "(web)" ? "web articles" : "r/" + k) + " (" + v + ")");
  const redditOnly = ![...subs.keys()].includes("(web)");
  return { threads: n, text: "Mentioned across " + n + (redditOnly ? " public Reddit thread" : n === 1 ? " public post or article" : " public posts or articles") + (redditOnly && n !== 1 ? "s" : "") + ": " + parts.join(", ") + "." };
}

// ---------- INR math ----------
export function parseInr(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : NaN;
  if (typeof v !== "string") return NaN;
  const s = v.replace(/[\u20B9,\s]|rs\.?|inr/gi, "");
  return /^-?\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
const money = (v) => Math.round(parseInr(v) * 100); // paise, avoids float drift

const BLOCKED_BRANDS = ["blinkit", "zepto", "swiggy", "instamart", "zomato", "flipkart", "amazon", "myntra", "bookmyshow", "ola", "uber", "rapido", "paytm", "phonepe", "gpay", "google pay", "makemytrip", "irctc", "redbus", "jio", "airtel", "cred", "dunzo", "bigbasket", "meesho", "nykaa", "ajio", "goibibo", "cleartrip", "yatra", "ixigo", "paypal", "razorpay", "hdfc", "icici", "sbi", "axis", "kotak", "lenskart", "eatsure", "magicpin", "tata", "reliance", "jiomart", "dominos", "mcdonald", "starbucks", "netflix", "hotstar", "spotify"];
export function brandWords(extra = []) { return [...new Set([...BLOCKED_BRANDS, ...extra.map((x) => String(x).toLowerCase())])]; }
export function findBrand(text, words) {
  const t = " " + String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
  return words.find((w) => t.includes(" " + w.replace(/[^a-z0-9]+/g, " ").trim() + " ")) || null;
}

const SECTION_LIMITS = { items: 4, checks: 3, fees: 4, discounts: 2, addons: 2 };
const SIDE_TEXT_KEYS = (side) => [
  side.subtitle, side.cta, side.warning, side.banner && side.banner.text,
  ...(side.items || []).map((i) => i.name), ...(side.checks || []).map((c) => c.label),
  ...(side.fees || []).map((f) => f.label), ...(side.discounts || []).map((d) => d.label), ...(side.addons || []).map((a) => a.label),
].filter(Boolean);

export function checkSide(side, name) {
  const e = [];
  if (!side || typeof side !== "object") return [name + ": missing"];
  if (!Array.isArray(side.items) || !side.items.length) e.push(name + ": needs at least one item");
  for (const k of Object.keys(SECTION_LIMITS)) if ((side[k] || []).length > SECTION_LIMITS[k]) e.push(name + "." + k + ": at most " + SECTION_LIMITS[k] + " rows so it fits the phone");
  const amounts = [];
  for (const i of side.items || []) { amounts.push(["item " + i.name, i.price]); if (i.qty != null && !(Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 9)) e.push(name + ": bad qty for " + i.name); }
  for (const k of ["fees", "discounts", "addons"]) for (const r of side[k] || []) amounts.push([k + " " + r.label, r.amount]);
  amounts.push(["subtotal", side.subtotal], ["total", side.total]);
  for (const [label, v] of amounts) { const n = parseInr(v); if (!(n >= 0)) e.push(name + ": " + label + " is not a non-negative INR number (" + JSON.stringify(v) + ")"); }
  if (e.length) return e;
  const sub = (side.items || []).reduce((a, i) => a + money(i.price) * (i.qty || 1), 0);
  if (sub !== money(side.subtotal)) e.push(name + ": subtotal " + side.subtotal + " does not equal the sum of line items " + sub / 100);
  const fees = (side.fees || []).reduce((a, f) => a + money(f.amount), 0);
  const disc = (side.discounts || []).reduce((a, d) => a + money(d.amount), 0);
  const add = (side.addons || []).filter((a) => a.included).reduce((a, x) => a + money(x.amount), 0);
  const total = sub + fees + add - disc;
  if (total < 0) e.push(name + ": discounts exceed the bill");
  if (total !== money(side.total)) e.push(name + ": total " + side.total + " does not equal subtotal + fees + included add-ons - discounts = " + total / 100);
  return e;
}

// Full check of a spec. Returns a list of error strings (empty = passes).
export function validateSpec(spec, { extraBrandWords = [] } = {}) {
  const e = [];
  if (!spec || typeof spec !== "object") return ["spec is missing"];
  const { current, concept } = spec;
  if (!spec.app_name || typeof spec.app_name !== "string") e.push("app_name is missing");
  e.push(...checkSide(current, "current"), ...checkSide(concept, "concept"));
  if (e.length) return e;

  const words = brandWords(extraBrandWords);
  const allText = [spec.app_name, ...SIDE_TEXT_KEYS(current), ...SIDE_TEXT_KEYS(concept), concept.callout && concept.callout.badge];
  for (const t of allText) { const b = findBrand(t, words); if (b) e.push("real brand name '" + b + "' appears in the mock text: " + JSON.stringify(t)); if (hasDash(String(t))) e.push("dash in text: " + JSON.stringify(t)); }

  // Apples to apples: same items, same shared fees, discounts and add-ons unless the concept declares the change.
  const same = (a, b) => JSON.stringify((a || []).map((i) => [i.name, i.qty || 1, money(i.price)])) === JSON.stringify((b || []).map((i) => [i.name, i.qty || 1, money(i.price)]));
  if (!same(current.items, concept.items)) e.push("items differ between CURRENT and CONCEPT; the cart must be identical");
  const changed = new Set((spec.concept_changes || []).map((x) => String(x).toLowerCase()));
  for (const [k, field] of [["fees", "amount"], ["discounts", "amount"], ["addons", "amount"]]) {
    const a = new Map((current[k] || []).map((r) => [r.label.toLowerCase(), r])), b = new Map((concept[k] || []).map((r) => [r.label.toLowerCase(), r]));
    for (const [label, r] of a) {
      if (!b.has(label)) { if (!changed.has(label)) e.push(k + " '" + r.label + "' exists only in CURRENT; list it in concept_changes if the concept removes it"); }
      else if (money(r[field]) !== money(b.get(label)[field]) && !changed.has(label)) e.push(k + " '" + r.label + "' has different amounts on the two phones (" + r[field] + " vs " + b.get(label)[field] + ")");
    }
    for (const [label, r] of b) if (!a.has(label) && !changed.has(label)) e.push(k + " '" + r.label + "' exists only in CONCEPT; list it in concept_changes if the concept adds it");
  }
  for (const [side, sub] of [["current", current.subtitle], ["concept", concept.subtitle]]) {
    if (sub && /\b(hidden|sneaky|trick\w*|manipulat\w*|deceptive|deceiv\w*|drip|dark pattern|misleading|unfair|scam\w*)\b/i.test(sub)) e.push(side + ".subtitle makes a claim about the company ('" + sub + "'); describe the screen design neutrally, for example 'Fee shown at the last step'");
  }
  // The concept must visibly differ and the callout must point at something that exists.
  const strip = (s) => JSON.stringify({ ...s, subtitle: undefined, callout: undefined, cta: undefined });
  if (strip(current) === strip(concept)) e.push("CONCEPT looks the same as CURRENT apart from labels and button text; change something visible such as a banner, a checkbox, a fee row, or an add-on");
  const co = concept.callout;
  if (!co || !co.badge || !co.target) e.push("concept.callout needs target and badge");
  else {
    if (!["items", "checks", "fees", "discounts", "addons", "banner", "cta", "total", "warning"].includes(co.target)) e.push("callout.target '" + co.target + "' is not a known section");
    else if (["items", "checks", "fees", "discounts", "addons"].includes(co.target) && !(concept[co.target] || []).length) e.push("callout.target '" + co.target + "' is empty on the concept phone");
    else if (["banner", "warning", "cta"].includes(co.target) && !concept[co.target]) e.push("callout.target '" + co.target + "' is not set on the concept phone");
    if (co.badge.length > 30) e.push("callout.badge is longer than 30 characters");
  }
  return e;
}

// ---------- concept validation ----------
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export function luminance(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); }

// Checks the arithmetic in "Calculation: 20,000,000 x 12% x 10% = 240,000" and that the result appears in the headline.
export function checkCalculation(assumptions, headline) {
  const line = (assumptions || []).find((a) => /calculation\s*:/i.test(a));
  if (!line) return "estimate_assumptions needs a line starting 'Calculation:' that shows the math";
  const m = line.match(/calculation\s*:\s*([^=]+)=\s*([\d,]+(?:\.\d+)?)/i);
  if (!m) return "Calculation line must look like 'Calculation: A x B x C = N'";
  const parts = m[1].split(/\s*[x\u00D7*]\s*/i).map((p) => p.trim()).filter(Boolean);
  let prod = 1;
  for (const p of parts) {
    const n = Number(p.replace(/[,%\u20B9]/g, "").replace(/\s/g, ""));
    if (!Number.isFinite(n)) return "Cannot read '" + p + "' in the calculation";
    prod *= p.includes("%") ? n / 100 : n;
  }
  if (parts.some((p) => /^100\s*%$/.test(p) || p === "1")) return "Remove the pointless factor (100% or 1) from the calculation";
  const claimed = Number(m[2].replace(/,/g, ""));
  if (Math.abs(prod - claimed) > Math.max(0.5, claimed * 0.005)) return "Calculation is wrong: the left side is " + Math.round(prod) + " but it says " + claimed;
  const nums = (headline.match(/[\d,]+(?:\.\d+)?/g) || []).map((n) => Number(n.replace(/,/g, "")));
  if (!nums.includes(claimed)) return "The headline must show the calculated number " + claimed.toLocaleString("en-US");
  return null;
}

export function validateConcept(c) {
  const e = [];
  const str = (k, min = 3) => { if (typeof c[k] !== "string" || c[k].trim().length < min) e.push(k + " is missing or too short"); };
  for (const k of ["slug", "product_slug", "product_name", "category", "title", "description_line_1", "description_line_2", "headline_estimate", "selection_rationale"]) str(k);
  if (c.slug && !kebab.test(c.slug)) e.push("slug must be kebab-case");
  if (c.product_slug && !kebab.test(c.product_slug)) e.push("product_slug must be kebab-case");
  const words = (c.title || "").trim().split(/\s+/).length;
  if (words < 3 || words > 8) e.push("title should be a punchy 4 to 6 words (got " + words + ")");
  if (c.status !== "Open") e.push('status must be "Open"');
  if (typeof c.headline_estimate === "string" && !/\(Estimate\)\s*$/.test(c.headline_estimate)) e.push('headline_estimate must end with "(Estimate)"');
  if (!Array.isArray(c.estimate_assumptions) || c.estimate_assumptions.length < 1 || c.estimate_assumptions.length > 3) e.push("estimate_assumptions needs 1 to 3 lines (got " + (Array.isArray(c.estimate_assumptions) ? c.estimate_assumptions.length : "none") + ")");
  else { const m = checkCalculation(c.estimate_assumptions, c.headline_estimate || ""); if (m) e.push(m); }
  const b = c.brand_badge;
  if (c.is_new_product) {
    if (!b || !/^[A-Z0-9]{1,2}$/.test(b.text || "") || !/^#[0-9a-fA-F]{6}$/.test(b.bg || "") || !/^#[0-9a-fA-F]{6}$/.test(b.fg || "")) e.push("brand_badge needs text (1 or 2 capitals), bg and fg as #rrggbb");
    else if (contrast(b.bg, b.fg) < 4.5) e.push("brand_badge contrast is " + contrast(b.bg, b.fg).toFixed(2) + ", needs at least 4.5");
  }
  const all = [c.title, c.description_line_1, c.description_line_2, c.headline_estimate, c.selection_rationale, ...(c.estimate_assumptions || [])].join(" \n ");
  if (hasDash(all)) e.push("contains an em or en dash");
  if (/\b\d[\d,.]*\s*(k\s+)?(upvotes?|votes?|likes|signatures)\b/i.test(all) || /\b(voted|upvoted)\b/i.test(all)) e.push("mentions vote counts, which would be fabricated");
  if (/\b(eliminates?|guarantees?|completely|never again|solves)\b/i.test([c.description_line_1, c.description_line_2].join(" "))) e.push("absolute claim in the description (use softer wording such as helps reduce)");
  if (/["\u201C][^"\u201D]{25,}["\u201D]/.test(all)) e.push("contains a long quoted sentence; no quotes are allowed");
  if (/\bu\/[A-Za-z0-9_-]+|https?:\/\//i.test(all)) e.push("contains a username or URL");
  return e;
}

const toks = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !["the", "and", "for", "with", "your", "before", "after", "option", "from"].includes(w)));
export function jaccard(a, b) { const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n); }

// Drops candidates whose slug exists, or that repeat an existing concept for the same product.
export function filterDuplicates(candidates, existing, { threshold = 0.5 } = {}) {
  const slugs = new Set(existing.map((x) => x.slug));
  const kept = [], dropped = [];
  for (const c of candidates) {
    const clash = existing.concat(kept).find((x) => x.slug === c.slug || ((x.product_slug || x.product) === c.product_slug && jaccard(x.title, c.title) >= threshold));
    if (slugs.has(c.slug) || clash) dropped.push({ slug: c.slug, reason: "duplicate of " + (clash ? clash.slug : c.slug) });
    else kept.push(c);
  }
  return { kept, dropped };
}

export function pickBadgeColor(existingBadges) {
  const palette = [["#1D4ED8", "#FFFFFF"], ["#047857", "#FFFFFF"], ["#B91C1C", "#FFFFFF"], ["#6D28D9", "#FFFFFF"], ["#B45309", "#FFFFFF"], ["#0E7490", "#FFFFFF"], ["#BE185D", "#FFFFFF"], ["#3F6212", "#FFFFFF"]];
  const used = new Set(existingBadges.map((b) => (b.bg || "").toUpperCase()));
  return palette.find(([bg]) => !used.has(bg)) || palette[0];
}

export function extractJson(text) {
  const t = String(text || "");
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fence ? fence[1] : t;
  const start = body.search(/[\[{]/);
  if (start < 0) throw new Error("no JSON in model output");
  const open = body[start], close = open === "{" ? "}" : "]";
  const raw = body.slice(start, body.lastIndexOf(close) + 1);
  try { return JSON.parse(raw); }
  catch {
    // Small, safe repairs: smart quotes around keys and values, trailing commas, stray control characters.
    const fixed = raw.replace(/[\u201C\u201D]/g, '"').replace(/,\s*([}\]])/g, "$1").replace(/[\u0000-\u001F]+/g, " ");
    return JSON.parse(fixed);
  }
}

// Finds the list in a model answer whatever it is called: the preferred key, a bare array, or the first array property.
export function firstArray(res, preferred) {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== "object") return [];
  if (Array.isArray(res[preferred])) return res[preferred];
  const k = Object.keys(res).find((x) => Array.isArray(res[x]) && res[x].length && typeof res[x][0] === "object");
  return k ? res[k] : [];
}

export function fill(template, vars) { return template.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? vars[k] : "")); }

// ---------- PR comment commands ----------
// "Rework this" (optionally followed by feedback) and "Rerun". Anything else is ignored.
export function parseComment(body) {
  const t = String(body || "").replace(/\n\s*-{3,}\s*\n\s*_Generated by[\s\S]*$/i, "").trim(); // ignore the sign-off footer
  const m = t.match(/^rework this\b[\s:,.\-]*([\s\S]*)$/i);
  if (m) return { kind: "rework", feedback: m[1].replace(/\s+/g, " ").trim().slice(0, 500) };
  if (/^rerun\b/i.test(t)) return { kind: "rerun" };
  return null;
}

// Rebuilds the model-facing concept from what is stored in concepts.json, for PRs made before full candidates were saved.
export function candidateFromSite(site, product) {
  const parts = String(site.description || "").split(/(?<=\.)\s+/);
  return {
    slug: site.slug, product_slug: site.product, product_name: (product && product.name) || site.product,
    is_new_product: false, brand_badge: (product && product.badge) || null, category: site.category || "other",
    title: site.title, description_line_1: parts[0] || "", description_line_2: parts.slice(1).join(" ") || parts[0] || "",
    headline_estimate: site.headline_estimate,
    estimate_assumptions: (site.assumptions || []).filter((a) => !/^These inputs are MockDrop assumptions/i.test(a)),
    status: "Open", selection_rationale: "Reworked from an earlier draft.", snippet_ids: [],
    source_summary: site.source_summary || "",
  };
}

// Builds source_signal for a concept from the snippets it cites. Reddit wins when any cited thread is from Reddit.
// source_score is the highest score actually reported by a cited Reddit thread, else null. It is never estimated.
export function sourceSignal(ids, snippets, date) {
  const by = new Map(snippets.map((s) => [s.id, s]));
  const used = [...new Set(ids)].map((id) => by.get(id)).filter(Boolean);
  if (!used.length) return null;
  const reddit = used.filter((s) => s.sub !== "(web)");
  const pick = reddit.length ? reddit : used;
  const scores = pick.map((s) => s.score).filter((x) => Number.isInteger(x) && x >= 0);
  return {
    source: reddit.length ? "reddit" : "web", label: reddit.length ? "Reddit" : "Web",
    source_score: reddit.length && scores.length ? Math.max(...scores) : null,
    thread_count: pick.length, captured_at: date,
  };
}

// Checks a source_signal object. Empty list = fine. Used by the pipeline and by the content tests.
export function validateSignal(sig) {
  if (sig == null) return [];
  const e = [];
  if (typeof sig !== "object") return ["source_signal must be an object"];
  if (!/^[a-z0-9-]+$/.test(sig.source || "")) e.push("source_signal.source must be lowercase letters, digits or dashes");
  if (sig.label != null && (typeof sig.label !== "string" || !sig.label.trim())) e.push("source_signal.label must be text");
  if (!(sig.source_score === null || (Number.isInteger(sig.source_score) && sig.source_score >= 0))) e.push("source_signal.source_score must be a whole number or null");
  if (!(sig.thread_count === null || (Number.isInteger(sig.thread_count) && sig.thread_count >= 1))) e.push("source_signal.thread_count must be a whole number of 1 or more, or null");
  if (sig.source_score == null && sig.thread_count == null) e.push("source_signal needs a score or a thread count");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sig.captured_at || "")) e.push("source_signal.captured_at must be YYYY-MM-DD");
  if (/[\u2013\u2014]/.test(JSON.stringify(sig))) e.push("source_signal contains a dash character");
  return e;
}
