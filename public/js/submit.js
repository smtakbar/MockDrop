(async function () {
  const form = document.getElementById("suggest-form");
  const company = document.getElementById("company");
  const list = document.getElementById("companies");
  const msg = document.getElementById("form-msg");
  let products = [];
  try {
    products = await (await fetch("/api/products")).json();
    for (const p of products) { const o = document.createElement("option"); o.value = p.name; list.appendChild(o); }
  } catch (e) {}
  const pre = new URLSearchParams(location.search).get("p");
  const hit = products.find((p) => p.slug === pre);
  if (hit) company.value = hit.name;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    const btn = form.querySelector("button");
    btn.disabled = true;
    try {
      const res = await fetch("/api/suggest", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: company.value, description: form.description.value, website: form.website.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      form.reset();
      const sim = document.getElementById("similar");
      if (sim) sim.textContent = "";
      msg.textContent = data.matched
        ? "Thank you. Your suggestion for " + data.matched + " was received. It will be reviewed in the weekly pass."
        : "Thank you. Your suggestion was received. The most wanted suggestions are drawn as concepts, and yours will be considered in the weekly review.";
    } catch (e) { msg.textContent = e.message; }
    btn.disabled = false;
    msg.focus();
  });
})();
