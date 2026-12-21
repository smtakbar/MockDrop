// Small badge beside a company name: an owner-supplied logo if configured, else a coloured letter badge.
// Every company gets its own accessible colour pair: the one in content/products.json ("badge"), else one picked
// from a fixed palette by hashing the slug, so a new app never shows a duplicate grey square.
// The company name is always written next to it, so the badge is decorative (empty alt, aria-hidden).
(function () {
  // Pairs are white text on a dark colour, all above 4.5:1 contrast.
  var PALETTE = ["#1D4ED8", "#047857", "#B91C1C", "#6D28D9", "#B45309", "#0E7490", "#BE185D", "#3F6212", "#4338CA", "#9A3412"];
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  var brands = null, waiting = [];
  function load() {
    if (brands || load.started) return; load.started = true;
    fetch("/api/products").then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }).then(function (list) {
      brands = {}; list.forEach(function (p) { if (p.badge) brands[p.slug] = p.badge; });
      waiting.forEach(function (w) { paint(w.el, w.slug, w.name); }); waiting = [];
    });
  }
  function paint(el, slug, name) {
    var b = brands && brands[slug];
    el.style.background = b ? b.bg : PALETTE[hash(slug) % PALETTE.length];
    el.style.color = b ? b.fg : "#FFFFFF";
    el.textContent = b ? b.text : name.charAt(0).toUpperCase();
  }
  function badge(slug, name) {
    var path = window.MOCKDROP && window.MOCKDROP.logos && window.MOCKDROP.logos[slug];
    if (path) {
      var img = document.createElement("img");
      img.className = "logo";
      img.src = path; img.alt = ""; img.width = 28; img.height = 28; img.loading = "lazy";
      return img;
    }
    var s = document.createElement("span");
    s.className = "logo logo-mono";
    s.setAttribute("aria-hidden", "true");
    paint(s, slug, name);
    if (brands) return s;
    waiting.push({ el: s, slug: slug, name: name }); load();
    return s;
  }
  window.MockDropLogo = { badge: badge };
})();
