(function () {
  const email = window.MOCKDROP && window.MOCKDROP.contactEmail;
  if (!email) return;
  const el = document.getElementById("contact");
  el.textContent = "For takedown requests or company responses, email ";
  const a = document.createElement("a");
  a.href = "mailto:" + email;
  a.textContent = email;
  el.appendChild(a);
  el.appendChild(document.createTextNode("."));
})();
