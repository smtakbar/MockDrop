(async function () {
  const root = document.getElementById("report");
  const status = document.getElementById("report-status");
  const { api, voteBox, employeeLink, el } = window.MockDropUI;
  try {
    const products = await (await fetch("/api/products")).json();
    // Source signals live on the concept list, so they are looked up by slug. They are display only.
    const signals = new Map();
    try { for (const c of await (await fetch("/api/concepts")).json()) signals.set(c.slug, c.source_signal); } catch (e) {}
    status.textContent = "";
    for (const p of products) {
      const r = await api("/api/most-wanted?product=" + encodeURIComponent(p.slug));
      const sec = el("section", { "aria-labelledby": "h-" + p.slug });
      const h2 = el("h2", { id: "h-" + p.slug });
      h2.appendChild(window.MockDropLogo.badge(p.slug, p.name));
      h2.appendChild(document.createTextNode(p.name));
      sec.appendChild(h2);
      sec.appendChild(el("h3", null, "Concepts"));
      if (!r.concepts.length) sec.appendChild(el("p", null, "No concepts yet."));
      else {
        const ol = el("ol", { class: "rank" });
        for (const c of r.concepts) {
          const li = el("li");
          li.appendChild(el("a", { href: "/c/" + c.slug }, c.title));
          li.appendChild(document.createTextNode(": " + c.up + " up, " + c.down + " down, " + c.week_up + " new upvotes this week (" + c.status.replaceAll("_", " ") + ")"));
          const sp = window.MockDropSource.pill(signals.get(c.slug));
          if (sp) { li.appendChild(document.createTextNode(" ")); li.appendChild(sp); }
          ol.appendChild(li);
        }
        sec.appendChild(ol);
      }
      sec.appendChild(el("h3", null, "Suggestion themes"));
      if (!r.themes.length) sec.appendChild(el("p", null, "No themes yet. New suggestions are grouped into draft themes each week, and a person reviews each theme before it appears here."));
      else {
        const ol = el("ol", { class: "rank" });
        for (const t of r.themes) {
          const li = el("li");
          li.appendChild(el("strong", null, t.label));
          li.appendChild(el("span", { class: "meta" }, " " + t.suggestions + (t.suggestions === 1 ? " suggestion" : " suggestions") + ", " + t.week_suggestions + " this week"));
          li.appendChild(el("br"));
          li.appendChild(document.createTextNode(t.summary));
          li.appendChild(voteBox(t, { theme: t.id }, "Vote on theme " + t.label));
          ol.appendChild(li);
        }
        sec.appendChild(ol);
      }
      if (r.ungrouped) sec.appendChild(el("p", { class: "meta" }, r.ungrouped + " new " + (r.ungrouped === 1 ? "suggestion is" : "suggestions are") + " waiting to be grouped into themes."));
      sec.appendChild(employeeLink(p.name));
      root.appendChild(sec);
    }
  } catch (e) { status.textContent = "Could not load the report. Please try again."; }
})();
