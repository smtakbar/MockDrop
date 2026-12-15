// Anonymous pilot counters: one visit per tab session, one concept view per concept per tab session.
// Sends no identifier, sets no cookie. Skipped when the browser sends Do Not Track or Global Privacy Control.
(function () {
  if (navigator.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  function once(key, body) {
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch (e) { return; }
    fetch("/api/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(function () {});
  }
  once("mockdrop_visit", { type: "visit" });
  const m = location.pathname.match(/^\/c\/([A-Za-z0-9-]+)\/?$/);
  if (m) once("mockdrop_view_" + m[1], { type: "concept_view", concept: m[1] });
})();
