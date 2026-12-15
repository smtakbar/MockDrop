(async function () {
  const slug = new URLSearchParams(location.search).get("p");
  const name = document.getElementById("product-name");
  const status = document.getElementById("product-status");
  try {
    const res = await fetch("/api/products");
    const products = await res.json();
    const p = products.find((x) => x.slug === slug);
    if (!p) { status.textContent = "Product not found."; return; }
    name.textContent = p.name;
    document.title = p.name + " concepts | MockDrop";
    status.textContent = "No concepts yet. Concept cards are added in Phase 4.";
  } catch (e) {
    status.textContent = "Could not load this product. Please try again.";
  }
})();
