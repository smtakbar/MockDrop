(async function () {
  const slug = new URLSearchParams(location.search).get("p");
  const name = document.getElementById("product-name");
  const status = document.getElementById("product-status");
  const box = document.getElementById("concepts");
  try {
    const products = await (await fetch("/api/products")).json();
    const p = products.find((x) => x.slug === slug);
    if (!p) { status.textContent = "Product not found."; return; }
    name.textContent = "";
    name.appendChild(window.MockDropLogo.badge(p.slug, p.name));
    name.appendChild(document.createTextNode(p.name));
    document.title = p.name + " concepts | MockDrop";
    const concepts = await window.MockDropUI.api("/api/concepts?product=" + encodeURIComponent(p.slug));
    if (!concepts.length) { status.textContent = "No concepts for " + p.name + " yet."; box.appendChild(window.MockDropUI.employeeLink(p.name)); return; }
    status.textContent = concepts.length + (concepts.length === 1 ? " concept" : " concepts") + ", ranked by votes.";
    for (const c of concepts) box.appendChild(window.MockDropUI.renderCard(c, false));
    box.appendChild(window.MockDropUI.employeeLink(p.name));
  } catch (e) {
    status.textContent = "Could not load this product. Please try again.";
  }
})();
