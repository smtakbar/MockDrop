// Themes page: approved suggestion clusters per company, read from the public most-wanted API. Raw suggestion text is never shown.
(async function () {
  const status = document.getElementById("themes-status");
  const root = document.getElementById("report");
  const fmt = new Intl.NumberFormat("en-US");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  try {
    const products = await (await fetch("/api/products")).json();
    const reports = await Promise.all(products.map((p) => fetch("/api/most-wanted?product=" + encodeURIComponent(p.slug)).then((r) => { if (!r.ok) throw new Error("bad"); return r.json(); })));
    status.textContent = "";
    const total = reports.reduce((n, r) => n + r.themes.length, 0);
    const waiting = reports.reduce((n, r) => n + (r.ungrouped || 0), 0);
    status.textContent = total
      ? fmt.format(total) + (total === 1 ? " theme" : " themes") + " across " + fmt.format(products.length) + " apps."
      : "No themes are published yet." + (waiting ? " " + fmt.format(waiting) + (waiting === 1 ? " suggestion is" : " suggestions are") + " waiting to be grouped." : "");
    for (const r of reports) {
      const sec = el("section");
      const h2 = el("h2");
      h2.appendChild(window.MockDropLogo.badge(r.product.slug, r.product.name));
      h2.appendChild(document.createTextNode(r.product.name));
      sec.appendChild(h2);
      if (!r.themes.length) {
        const d = el("div", "empty"); d.appendChild(el("b", null, "No themes yet"));
        d.appendChild(document.createTextNode("New suggestions are grouped each week and reviewed by a person before they appear here."));
        sec.appendChild(d);
      } else {
        const max = Math.max(1, ...r.themes.map((t) => t.suggestions));
        const ul = el("ul", "clist");
        for (const t of r.themes) {
          const li = el("li", "cl-row");
          const top = el("div", "cl-top"); top.appendChild(el("span", null, t.label)); top.appendChild(el("span", null, fmt.format(t.suggestions)));
          li.appendChild(top);
          li.appendChild(el("div", "cl-sub", t.summary));
          const bar = el("div", "bar"); bar.setAttribute("role", "presentation");
          const fill = el("i"); fill.style.width = Math.max(4, Math.round((t.suggestions / max) * 100)) + "%"; bar.appendChild(fill);
          li.appendChild(bar);
          ul.appendChild(li);
        }
        sec.appendChild(ul);
      }
      root.appendChild(sec);
    }
    if (waiting && total) root.insertAdjacentElement("afterend", Object.assign(el("p", "meta", fmt.format(waiting) + (waiting === 1 ? " new suggestion is" : " new suggestions are") + " waiting to be grouped into themes."), {}));
  } catch (e) { status.textContent = "Could not load themes. Please try again."; }
})();
