// Shared concept card rendering and voting. No framework. Uses textContent only (no innerHTML).
(function () {
  const STATUS = { open: "Open", under_review: "Under review", shipped: "Shipped", archived: "Archived" };

  function deviceId() {
    let id = null;
    try { id = localStorage.getItem("mockdrop_device"); } catch (e) {}
    if (!id) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      id = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
      try { localStorage.setItem("mockdrop_device", id); } catch (e) {}
    }
    return id;
  }

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }

  async function api(path, opts) {
    const res = await fetch(path, Object.assign({ headers: { "X-Device": deviceId(), "Content-Type": "application/json" } }, opts));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  function shareLinks(c) {
    const page = location.origin + "/c/" + c.slug;
    const text = c.title + " (Estimate: " + window.MockDropSource.displayEstimate(c.headline_estimate) + "). Unofficial " + c.product_name + " concept.";
    const wrap = el("p", { class: "share" });
    wrap.appendChild(document.createTextNode("Share: "));
    const li = el("a", { href: "https://www.linkedin.com/sharing/share-offsite/?url=" + encodeURIComponent(page), target: "_blank", rel: "noopener noreferrer" }, "LinkedIn");
    const x = el("a", { href: "https://x.com/intent/post?text=" + encodeURIComponent(text) + "&url=" + encodeURIComponent(page), target: "_blank", rel: "noopener noreferrer" }, "X");
    wrap.appendChild(li);
    wrap.appendChild(document.createTextNode(" | "));
    wrap.appendChild(x);
    return wrap;
  }

  function voteBox(c, target, label) {
    const box = el("div", { class: "votes", role: "group", "aria-label": label || "Vote on this concept" });
    const msg = el("p", { class: "vote-msg", role: "status" });
    const up = el("button", { type: "button", "aria-label": "Upvote" });
    const down = el("button", { type: "button", "aria-label": "Downvote" });
    let state = { up: c.up, down: c.down, mine: c.mine || 0 };
    const hasSource = !!window.MockDropSource.describe(c.source_signal);
    function paint() {
      // With no votes yet, the source pill anchors the card and the vote buttons stay quieter, still one click away.
      box.classList.toggle("votes-quiet", hasSource && state.up === 0 && state.down === 0 && state.mine === 0);
      up.textContent = "Upvote " + state.up;
      down.textContent = "Downvote " + state.down;
      up.setAttribute("aria-pressed", state.mine === 1 ? "true" : "false");
      down.setAttribute("aria-pressed", state.mine === -1 ? "true" : "false");
    }
    async function cast(v) {
      const value = state.mine === v ? 0 : v;
      msg.textContent = "";
      up.disabled = down.disabled = true;
      try {
        state = await api("/api/vote", { method: "POST", body: JSON.stringify(Object.assign({}, target || { concept: c.slug }, { device: deviceId(), value })) });
      } catch (e) { msg.textContent = e.message; }
      up.disabled = down.disabled = false;
      paint();
    }
    up.addEventListener("click", () => cast(1));
    down.addEventListener("click", () => cast(-1));
    paint();
    box.append(up, down, msg);
    return box;
  }

  const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  // What-if calculator: plain arithmetic on the inputs listed in content/concepts.json. No AI, no network.
  function whatIf(c) {
    const m = c.model;
    if (!m) return null;
    const wrap = el("div", { class: "whatif" });
    wrap.appendChild(el("p", null, "Try your own numbers"));
    wrap.appendChild(el("p", { class: "meta" }, "A what-if you control. It is not a prediction and not company data."));
    const inputs = m.inputs.map((inp, i) => {
      const id = "wi-" + c.slug + "-" + i;
      const field = el("input", { id, type: "number", inputmode: "decimal", min: "0", step: "any", value: String(inp.value) });
      if (inp.kind === "percent") field.setAttribute("max", "100");
      const row = el("p");
      row.append(el("label", { for: id }, inp.label + (inp.kind === "percent" ? " (%)" : "")), el("br"), field);
      wrap.appendChild(row);
      return field;
    });
    const out = el("p", { class: "estimate", role: "status" });
    const reset = el("button", { type: "button" }, "Reset to the original numbers");
    function calc() {
      let r = 1;
      for (let i = 0; i < inputs.length; i++) {
        let v = parseFloat(inputs[i].value);
        if (!isFinite(v) || v < 0) { out.textContent = "Enter a number of 0 or more in every box."; return; }
        if (m.inputs[i].kind === "percent") { if (v > 100) { out.textContent = "Percentages can be at most 100."; return; } v = v / 100; }
        else if (v > 1e11) { out.textContent = "That number is too large."; return; }
        r *= v;
      }
      const base = m.base_result;
      const diff = base ? Math.round(((r - base) / base) * 100) : 0;
      out.textContent = "With your numbers: about " + fmt.format(Math.round(r)) + " " + m.result_label + ". Original estimate: " + fmt.format(base) + "." +
        (diff === 0 ? "" : " That is " + Math.abs(diff) + "% " + (diff > 0 ? "higher" : "lower") + ".");
    }
    inputs.forEach((f) => f.addEventListener("input", calc));
    reset.addEventListener("click", () => { inputs.forEach((f, i) => { f.value = String(m.inputs[i].value); }); calc(); });
    wrap.append(out, reset);
    calc();
    return wrap;
  }

  const REASONS = ["Looks like an official company design", "Contains a logo or trademark", "Misleading or wrong estimate", "Offensive or other problem"];
  function reportBox(c) {
    const d = el("details", { class: "report" });
    d.appendChild(el("summary", null, "Report a problem with this concept"));
    const id = "reason-" + c.slug;
    d.appendChild(el("label", { for: id }, "What is wrong?"));
    const sel = el("select", { id });
    for (const r of REASONS) sel.appendChild(el("option", { value: r }, r));
    const btn = el("button", { type: "button" }, "Send report");
    const msg = el("p", { role: "status" });
    btn.addEventListener("click", async () => {
      btn.disabled = true; msg.textContent = "";
      try {
        await api("/api/flag", { method: "POST", body: JSON.stringify({ concept: c.slug, device: deviceId(), reason: sel.value }) });
        msg.textContent = "Thank you. Your report was received.";
      } catch (e) { msg.textContent = e.message; }
      btn.disabled = false;
    });
    d.append(sel, btn, msg);
    return d;
  }

  function renderCard(c, detail) {
    const card = el(detail ? "article" : "article", { class: "card" });
    const h = el(detail ? "h1" : "h2");
    if (detail) h.textContent = c.title;
    else { const a = el("a", { href: "/c/" + c.slug }, c.title); h.appendChild(a); }
    card.appendChild(h);
    const meta = el("p", { class: "meta" });
    meta.appendChild(el("span", { class: "badge badge-" + c.status }, STATUS[c.status] || c.status));
    meta.appendChild(document.createTextNode(" "));
    meta.appendChild(window.MockDropLogo.badge(c.product_slug, c.product_name));
    meta.appendChild(document.createTextNode(c.product_name));
    const sp = window.MockDropSource.pill(c.source_signal);
    if (sp) { meta.appendChild(document.createTextNode(" ")); meta.appendChild(sp); }
    card.appendChild(meta);
    const img = c.after_image_path || c.before_image_path;
    if (img) {
      const fig = el("figure", { class: "shot" });
      fig.appendChild(el("img", { src: img, alt: "Side by side: the current " + c.product_name + " style screen on the left and the concept on the right. " + c.title + ".", loading: detail ? "eager" : "lazy", width: "1344", height: "756" }));
      fig.appendChild(el("figcaption", null, "Unofficial concept. Not affiliated with or endorsed by " + c.product_name + "."));
      card.appendChild(fig);
    }
    card.appendChild(el("p", null, c.description));
    const est = el("p", { class: "estimate" });
    est.appendChild(el("span", { class: "tag" }, "Estimate"));
    est.appendChild(document.createTextNode(" " + window.MockDropSource.displayEstimate(c.headline_estimate)));
    card.appendChild(est);
    const d = el("details");
    d.appendChild(el("summary", null, "Assumptions behind this estimate"));
    const ul = el("ul");
    for (const line of c.estimate_assumptions.split("\n")) if (line.trim()) ul.appendChild(el("li", null, line.trim()));
    d.appendChild(ul);
    const wi = whatIf(c);
    if (wi) d.appendChild(wi);
    card.appendChild(d);
    card.appendChild(voteBox(c));
    card.appendChild(shareLinks(c));
    card.appendChild(reportBox(c));
    return card;
  }

  function employeeLink(productName) {
    const p = el("p", { class: "note employee" });
    const email = window.MOCKDROP && window.MOCKDROP.contactEmail;
    if (email) {
      const label = "Work at " + productName + "? Send an official response or status update";
      p.appendChild(el("a", { href: "mailto:" + email + "?subject=" + encodeURIComponent("Official response: " + productName + " (MockDrop)") }, label));
    } else {
      p.appendChild(document.createTextNode("No response from " + productName + " yet. Official responses will be accepted once MockDrop publishes a contact address."));
    }
    return p;
  }

  window.MockDropUI = { api, renderCard, voteBox, employeeLink, el };
})();
