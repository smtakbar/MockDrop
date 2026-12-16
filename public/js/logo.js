// Small badge shown beside a company name: the owner-supplied logo if configured, else a neutral letter badge.
// The company name is always written next to it, so the badge is decorative (empty alt, aria-hidden).
(function () {
  function badge(slug, name) {
    const path = window.MOCKDROP && window.MOCKDROP.logos && window.MOCKDROP.logos[slug];
    if (path) {
      const img = document.createElement("img");
      img.className = "logo";
      img.src = path; img.alt = ""; img.width = 28; img.height = 28; img.loading = "lazy";
      return img;
    }
    const s = document.createElement("span");
    s.className = "logo logo-mono";
    s.setAttribute("aria-hidden", "true");
    s.textContent = name.charAt(0).toUpperCase();
    return s;
  }
  window.MockDropLogo = { badge: badge };
})();
