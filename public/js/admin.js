(function () {
  let token = "";
  const msg = document.getElementById("msg");
  const box = document.getElementById("themes");
  const el = (t, a, x) => { const n = document.createElement(t); if (a) for (const k in a) n.setAttribute(k, a[k]); if (x != null) n.textContent = x; return n; };
  async function call(path, opts) {
    const res = await fetch(path, Object.assign({ headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" } }, opts));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ").");
    return data;
  }
  function render(themes) {
    box.textContent = "";
    if (!themes.length) { msg.textContent = "No draft themes to review."; return; }
    msg.textContent = themes.length + " draft " + (themes.length === 1 ? "theme" : "themes") + " to review.";
    for (const t of themes) {
      const f = el("fieldset", { class: "card" });
      f.appendChild(el("legend", null, t.product_name + ", draft #" + t.id));
      f.appendChild(el("p", { class: "meta" }, "Private tags: " + (t.tags || "none")));
      const ul = el("ul");
      for (const s of t.suggestions) ul.appendChild(el("li", null, "(" + (s.company_name || "?") + ") " + s.what));
      f.appendChild(ul);
      const l = el("input", { type: "text", id: "l" + t.id, maxlength: "80", value: "" });
      const sm = el("input", { type: "text", id: "s" + t.id, maxlength: "200", value: "" });
      f.appendChild(el("p")).append(el("label", { for: "l" + t.id }, "Public theme label (3 to 80 characters, written fresh, no personal details)"), el("br"), l);
      f.appendChild(el("p")).append(el("label", { for: "s" + t.id }, "Public one-line summary (10 to 200 characters)"), el("br"), sm);
      const ok = el("button", { type: "button" }, "Approve and publish");
      const no = el("button", { type: "button" }, "Reject (ungroup)");
      const row = el("p"); row.append(ok, " ", no); f.appendChild(row);
      ok.addEventListener("click", async () => {
        try { await call("/api/admin/themes", { method: "POST", body: JSON.stringify({ id: t.id, action: "approve", label: l.value, summary: sm.value }) }); f.remove(); msg.textContent = "Approved."; }
        catch (e) { msg.textContent = e.message; }
        msg.focus();
      });
      no.addEventListener("click", async () => {
        if (!confirm("Reject this draft? Its suggestions go back to ungrouped.")) return;
        try { await call("/api/admin/themes", { method: "POST", body: JSON.stringify({ id: t.id, action: "reject" }) }); f.remove(); msg.textContent = "Rejected."; }
        catch (e) { msg.textContent = e.message; }
        msg.focus();
      });
      box.appendChild(f);
    }
  }
  async function load() { render(await call("/api/admin/themes?status=draft")); }
  document.getElementById("auth").addEventListener("submit", async (ev) => {
    ev.preventDefault(); token = document.getElementById("token").value.trim(); msg.textContent = "Loading...";
    try { await load(); } catch (e) { msg.textContent = e.message; }
  });
  document.getElementById("group").addEventListener("click", async () => {
    token = document.getElementById("token").value.trim(); msg.textContent = "Grouping...";
    try {
      const r = await call("/api/admin/cluster", { method: "POST", body: "{}" });
      await load();
      msg.textContent = r.newDrafts + " new drafts, " + r.attached + " attached to existing themes (engine: " + r.engine + "). " + msg.textContent;
    } catch (e) { msg.textContent = e.message; }
  });
})();
