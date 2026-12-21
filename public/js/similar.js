// "Already drawn" hint on /submit. Runs entirely in the browser against the public concept list.
// Simple word-overlap matching: nothing typed here is sent anywhere until the form is submitted.
(function () {
  const area = document.getElementById("similar");
  const desc = document.getElementById("description");
  const company = document.getElementById("company");
  if (!area || !desc) return;
  const STOP = new Set("the and for you your that this with from have has are was not but can could should would will just when what which how why all any more some app apps want need like make add allow let show please into over under about than then them they their there here also very much".split(" "));
  const toks = (t) => String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w));
  let concepts = null, timer = null;
  fetch("/api/concepts").then((r) => r.json()).then((c) => { concepts = c.map((x) => ({ x, set: new Set(toks(x.title + " " + x.description)) })); }).catch(() => {});
  function render(list) {
    area.textContent = "";
    if (!list.length) return;
    const p = document.createElement("p");
    p.textContent = "A similar concept may already exist. You can upvote it instead of repeating the idea:";
    const ul = document.createElement("ul");
    for (const x of list) {
      const li = document.createElement("li"), a = document.createElement("a");
      a.href = "/c/" + x.slug; a.textContent = x.title; li.append(a, " (" + x.product_name + ")"); ul.appendChild(li);
    }
    area.append(p, ul);
  }
  function check() {
    if (!concepts) return;
    const mine = new Set(toks(desc.value));
    if (desc.value.trim().length < 15 || mine.size < 2) { area.textContent = ""; return; }
    const co = company ? company.value.trim().toLowerCase() : "";
    const hits = concepts.map((c) => {
      let shared = 0;
      for (const w of mine) if (c.set.has(w)) shared++;
      const overlap = shared / Math.sqrt(mine.size * c.set.size);
      const sameCo = co && c.x.product_name.toLowerCase() === co;
      // The overlap itself must reach 0.2. The same-company bonus only orders results, it never lets a weak match in.
      return { x: c.x, shared, overlap, score: overlap + (sameCo ? 0.1 : 0) };
    }).filter((h) => h.shared >= 2 && h.overlap >= 0.2).sort((a, b) => b.score - a.score).slice(0, 3);
    render(hits.map((h) => h.x));
  }
  desc.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(check, 400); });
  if (company) company.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(check, 400); });
})();
