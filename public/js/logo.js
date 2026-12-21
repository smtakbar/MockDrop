// Small badge shown beside a company name: the owner-supplied logo if configured, else a colored monogram.
// The company name is always written next to it, so the badge is decorative (empty alt, aria-hidden).
// Monograms are MockDrop's own neutral initials, not company marks.
(function () {
  const PALETTE = [
    ["#FEF08A", "#713F12"], ["#FECDD3", "#9F1239"], ["#BFDBFE", "#1E3A8A"],
    ["#D9F99D", "#365314"], ["#FED7AA", "#9A3412"], ["#DDD6FE", "#5B21B6"],
    ["#A5F3FC", "#155E75"], ["#FBCFE8", "#9D174D"],
  ];
  const FIXED = { blinkit: 0, bookmyshow: 1, flipkart: 2, ola: 3, "swiggy-instamart": 4, zepto: 5 };
  function colors(slug) {
    if (slug in FIXED) return PALETTE[FIXED[slug]];
    let h = 0;
    for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }
  function monogram(name) {
    const words = name.split(/[\s-]+/).filter(Boolean);
    if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
    const caps = name.match(/[A-Z]/g) || [];
    if (caps.length > 1) return (caps[0] + caps[1]).toUpperCase();
    return name.charAt(0).toUpperCase();
  }
  function badge(slug, name, large) {
    const path = window.MOCKDROP && window.MOCKDROP.logos && window.MOCKDROP.logos[slug];
    if (path) {
      const img = document.createElement("img");
      img.className = "logo";
      img.src = path; img.alt = ""; img.width = 28; img.height = 28; img.loading = "lazy";
      return img;
    }
    const s = document.createElement("span");
    s.className = "logo logo-mono" + (large ? " logo-lg" : "");
    s.setAttribute("aria-hidden", "true");
    const c = colors(slug);
    s.style.background = c[0]; s.style.color = c[1];
    s.textContent = monogram(name);
    return s;
  }
  window.MockDropLogo = { badge: badge };
})();
