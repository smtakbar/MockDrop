(async function () {
  const list = document.getElementById("products");
  try {
    const res = await fetch("/api/products");
    if (!res.ok) throw new Error("bad status");
    const products = await res.json();
    list.textContent = "";
    for (const p of products) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "/product?p=" + encodeURIComponent(p.slug);
      a.appendChild(window.MockDropLogo.badge(p.slug, p.name));
      a.appendChild(document.createTextNode(p.name));
      li.appendChild(a);
      list.appendChild(li);
    }
  } catch (e) {
    list.textContent = "";
    const li = document.createElement("li");
    li.textContent = "Could not load products. Please try again.";
    list.appendChild(li);
  }
})();
