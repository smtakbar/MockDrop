// External source pill: "Reddit · 25 upvotes" or "Web · 3+ articles". It describes where the complaint was seen.
// It is not a MockDrop vote and is never added to the vote totals. Works in the browser and in Node (for tests).
(function () {
  var DOT = "\u00B7";
  // Add a source here and it works everywhere. tone is the CSS class suffix; scoreUnit is only used when a real score exists.
  var CONFIG = {
    reddit: { label: "Reddit", tone: "reddit", scoreUnit: "upvotes", countUnit: ["thread", "threads"], where: "the original Reddit thread" },
    web: { label: "Web", tone: "slate", scoreUnit: "points", countUnit: ["article", "articles"], where: "the original web page" },
    news: { label: "News", tone: "slate", scoreUnit: "points", countUnit: ["article", "articles"], where: "the original article" },
    x: { label: "X", tone: "charcoal", scoreUnit: "likes", countUnit: ["post", "posts"], where: "the original post" },
    playstore: { label: "Play Store", tone: "emerald", scoreUnit: "ratings", countUnit: ["review", "reviews"], where: "the original review" },
  };
  var DEFAULT = { label: "Source", tone: "slate", scoreUnit: "points", countUnit: ["source", "sources"], where: "the original post" };
  var nf = typeof Intl !== "undefined" ? new Intl.NumberFormat("en-US") : { format: String };

  // Returns { name, metric, text, title, tone } or null when there is nothing honest to show.
  function describe(sig) {
    if (!sig || typeof sig !== "object" || typeof sig.source !== "string") return null;
    var cfg = CONFIG[sig.source.toLowerCase()] || DEFAULT;
    var name = (typeof sig.label === "string" && sig.label.trim()) || cfg.label;
    var tone = CONFIG[sig.source.toLowerCase()] ? cfg.tone : "slate";
    var score = Number.isInteger(sig.source_score) && sig.source_score >= 0 ? sig.source_score : null;
    var n = Number.isInteger(sig.thread_count) && sig.thread_count >= 1 ? sig.thread_count : null;
    var note = " External complaint interest, not MockDrop votes.";
    if (score !== null) {
      var metric = nf.format(score) + " " + cfg.scoreUnit;
      return { name: name, metric: metric, text: name + " " + DOT + " " + metric, tone: tone, title: nf.format(score) + " " + cfg.scoreUnit + " on " + cfg.where + "." + note };
    }
    if (n !== null) {
      var unit = cfg.countUnit[n === 1 ? 0 : 1];
      var m = (n === 1 ? "1 " : nf.format(n) + "+ ") + unit;
      return { name: name, metric: m, text: name + " " + DOT + " " + m, tone: tone,
        title: (n === 1 ? "Mentioned in 1 public " + name + " " + unit : "Mentioned in at least " + nf.format(n) + " public " + name + " " + unit) + "." + note };
    }
    return null;
  }

  // Builds the pill element, or returns null so callers can simply skip it.
  function pill(sig, doc) {
    var d = describe(sig);
    if (!d) return null;
    doc = doc || document;
    var el = doc.createElement("span");
    el.className = "src-pill src-" + d.tone;
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", d.title);
    el.setAttribute("title", d.title);
    var dot = doc.createElement("i"); dot.className = "src-dot"; dot.setAttribute("aria-hidden", "true");
    var nm = doc.createElement("b"); nm.textContent = d.name;
    var sep = doc.createElement("span"); sep.className = "src-sep"; sep.setAttribute("aria-hidden", "true"); sep.textContent = DOT;
    var mt = doc.createElement("span"); mt.className = "src-metric"; mt.textContent = d.metric;
    el.appendChild(dot); el.appendChild(nm); el.appendChild(sep); el.appendChild(mt);
    return el;
  }

  // The card already has an "Estimate" tag, so a trailing "(Estimate)" is dropped for display only.
  function displayEstimate(s) { return String(s || "").replace(/\s*\(Estimate\)\s*$/i, ""); }

  var api = { describe: describe, pill: pill, displayEstimate: displayEstimate, CONFIG: CONFIG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.MockDropSource = api;
})();
