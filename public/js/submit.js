(async function () {
  const form = document.getElementById("suggest-form");
  const sel = document.getElementById("product");
  const msg = document.getElementById("form-msg");
  try {
    const products = await (await fetch("/api/products")).json();
    for (const p of products) {
      const o = document.createElement("option");
      o.value = p.slug; o.textContent = p.name; sel.appendChild(o);
    }
  } catch (e) { msg.textContent = "Could not load products. Please reload the page."; }
  const pre = new URLSearchParams(location.search).get("p");
  if (pre) sel.value = pre;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    const btn = form.querySelector("button");
    btn.disabled = true;
    try {
      const res = await fetch("/api/suggest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: sel.value, what: form.what.value, why: form.why.value, website: form.website.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      form.reset();
      msg.textContent = "Thank you. Your suggestion was received. It will be reviewed in the weekly pass.";
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false;
    msg.focus();
  });
})();
