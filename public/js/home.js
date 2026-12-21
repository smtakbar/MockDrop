// Home page: live counts, AI clusters, weekly trending and the teardown grid. All numbers come from the existing API.
(async function () {
  const $ = (id) => document.getElementById(id);
  const fmt = new Intl.NumberFormat("en-US");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  function empty(box, title, text) {
    box.textContent = "";
    const d = el("div", "empty"); d.appendChild(el("b", null, title)); d.appendChild(document.createTextNode(text)); box.appendChild(d);
  }
  const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r.json(); };

  const q = (new URLSearchParams(location.search).get("q") || "").trim();
  const search = $("q");
  if (search) search.value = q;

  let products = [], concepts = [], reports = [];
  try { products = await get("/api/products"); } catch (e) {}
  try { concepts = await get("/api/concepts"); } catch (e) {}
  const results = await Promise.all(products.map((p) => get("/api/most-wanted?product=" + encodeURIComponent(p.slug)).catch(() => null)));
  reports = results.filter(Boolean);
  const byProduct = new Map(products.map((p) => [p.slug, p]));

  // counts
  const themes = reports.flatMap((r) => r.themes.map((t) => ({ ...t, product: r.product })));
  $("n-patterns").textContent = fmt.format(concepts.length);
  $("n-apps").textContent = fmt.format(products.length);
  $("n-themes").textContent = fmt.format(themes.length);

  // clusters tile
  const cbox = $("clusters");
  const waiting = reports.reduce((n, r) => n + (r.ungrouped || 0), 0);
  if (!reports.length) empty(cbox, "Clusters unavailable", "Could not load clusters. Please try again.");
  else if (!themes.length) {
    empty(cbox, "No clusters yet", waiting
      ? fmt.format(waiting) + (waiting === 1 ? " suggestion is" : " suggestions are") + " waiting to be grouped. A person reviews each draft before it appears here."
      : "Suggestions are grouped into themes each week and reviewed by a person before they appear here.");
  } else {
    const top = themes.slice().sort((a, b) => (b.suggestions + b.up - b.down) - (a.suggestions + a.up - a.down)).slice(0, 4);
    const max = Math.max(1, ...top.map((t) => t.suggestions));
    const ul = el("ul", "clist");
    for (const t of top) {
      const li = el("li", "cl-row");
      const row = el("div", "cl-top");
      row.appendChild(el("span", null, t.label));
      row.appendChild(el("span", null, fmt.format(t.suggestions)));
      li.appendChild(row);
      li.appendChild(el("div", "cl-sub", t.product.name + (t.suggestions === 1 ? ", 1 suggestion" : ", " + fmt.format(t.suggestions) + " suggestions")));
      const bar = el("div", "bar"); bar.setAttribute("role", "presentation");
      const fill = el("i"); fill.style.width = Math.max(4, Math.round((t.suggestions / max) * 100)) + "%";
      bar.appendChild(fill); li.appendChild(bar);
      ul.appendChild(li);
    }
    cbox.textContent = ""; cbox.appendChild(ul);
  }

  // trending tile
  const tbox = $("trending");
  const board = reports.flatMap((r) => r.concepts.map((c) => ({ ...c, product: r.product })));
  if (!board.length) empty(tbox, "Nothing to rank yet", "Concepts appear here once they are published.");
  else {
    board.sort((a, b) => (b.week_up - a.week_up) || ((b.up - b.down) - (a.up - a.down)));
    const top = board.slice(0, 5);
    const ul = el("ul", "rlist");
    top.forEach((c, i) => {
      const li = el("li");
      li.appendChild(el("span", "rank-n", String(i + 1)));
      const main = el("div", "r-main");
      const a = el("a", null, c.title); a.href = "/c/" + c.slug; main.appendChild(a);
      const sub = el("span"); sub.appendChild(window.MockDropLogo.badge(c.product.slug, c.product.name));
      sub.lastChild.style.marginRight = "6px"; sub.lastChild.style.width = "18px"; sub.lastChild.style.height = "18px"; sub.lastChild.style.lineHeight = "18px"; sub.lastChild.style.fontSize = ".6rem"; sub.lastChild.style.borderRadius = "6px";
      sub.appendChild(document.createTextNode(c.product.name)); main.appendChild(sub);
      li.appendChild(main);
      const pill = el("span", "pill pill-up" + (c.up ? "" : " pill-zero"), "\u25B2 " + fmt.format(c.up));
      pill.setAttribute("aria-label", fmt.format(c.up) + " upvotes");
      li.appendChild(pill);
      ul.appendChild(li);
    });
    tbox.textContent = ""; tbox.appendChild(ul);
    if (!board.some((c) => c.up || c.down)) {
      const p = el("p", "meta", "No votes yet. Upvote a concept to start the ranking."); p.style.marginTop = "12px"; tbox.appendChild(p);
    }
  }

  // teardown grid
  const grid = $("products");
  const count = $("grid-count");
  const STATUS = { open: "Open", under_review: "Under review", shipped: "Shipped", archived: "Archived" };
  function render(filter) {
    grid.textContent = "";
    const f = filter.toLowerCase();
    const list = concepts.filter((c) => !f || (c.title + " " + c.product_name + " " + c.description).toLowerCase().includes(f));
    count.textContent = filter ? fmt.format(list.length) + " of " + fmt.format(concepts.length) + " patterns match \u201C" + filter + "\u201D" : fmt.format(concepts.length) + (concepts.length === 1 ? " pattern" : " patterns");
    if (!list.length) {
      const li = el("li", "grid-empty");
      empty(li, concepts.length ? "No patterns match" : "No patterns yet", concepts.length ? "Try a different search, or clear it to see every pattern." : "Concepts will appear here as they are published.");
      grid.appendChild(li); return;
    }
    for (const c of list) {
      const p = byProduct.get(c.product_slug) || {};
      const li = el("li", "card tile td");
      const head = el("div", "td-head");
      head.appendChild(window.MockDropLogo.badge(c.product_slug, c.product_name, true));
      const nm = el("div"); nm.appendChild(el("div", "td-name", c.product_name)); nm.appendChild(el("div", "td-cat", p.category || "App"));
      head.appendChild(nm);
      head.appendChild(el("span", "badge badge-" + c.status, STATUS[c.status] || c.status));
      li.appendChild(head);
      const h = el("h3"); const a = el("a", null, c.title); a.href = "/c/" + c.slug; h.appendChild(a); li.appendChild(h);
      const fr = el("div", "frame");
      const img = el("img"); img.src = c.after_image_path; img.loading = "lazy"; img.width = 1344; img.height = 756;
      img.alt = "Side by side: current " + c.product_name + " style screen and the concept. " + c.title + ".";
      fr.appendChild(img); li.appendChild(fr);
      const co = el("p", "callout"); co.appendChild(el("span", "tag", "Estimate")); co.appendChild(document.createTextNode(" " + window.MockDropSource.displayEstimate(c.headline_estimate))); li.appendChild(co);
      const foot = el("div", "td-foot");
      const up = el("span", "pill pill-up" + (c.up ? "" : " pill-zero"), "\u25B2 " + fmt.format(c.up)); up.setAttribute("aria-label", fmt.format(c.up) + " upvotes");
      const down = el("span", "pill pill-up" + (c.down ? "" : " pill-zero"), "\u25BC " + fmt.format(c.down)); down.setAttribute("aria-label", fmt.format(c.down) + " downvotes");
      const sp = window.MockDropSource.pill(c.source_signal);
      if (sp) foot.appendChild(sp);
      foot.append(up, down);
      const more = el("a", "push", "View pattern"); more.href = "/c/" + c.slug; foot.appendChild(more);
      li.appendChild(foot);
      grid.appendChild(li);
    }
  }
  render(q);
  if (search) search.addEventListener("input", () => render(search.value.trim()));
})();
