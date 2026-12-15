(async function () {
  const status = document.getElementById("concept-status");
  const box = document.getElementById("concept");
  const m = location.pathname.match(/^\/c\/([A-Za-z0-9-]+)\/?$/);
  if (!m) { status.textContent = "Concept not found. Open a concept from a product page."; return; }
  try {
    const c = await window.MockDropUI.api("/api/concept/" + encodeURIComponent(m[1]));
    status.textContent = "";
    document.title = c.title + " | Unofficial " + c.product_name + " concept | MockDrop";
    box.appendChild(window.MockDropUI.renderCard(c, true));
    const back = document.createElement("p");
    const a = document.createElement("a");
    a.href = "/product?p=" + encodeURIComponent(c.product_slug);
    a.textContent = "More " + c.product_name + " concepts";
    back.appendChild(a);
    box.appendChild(back);
  } catch (e) {
    status.textContent = "Concept not found.";
  }
})();
