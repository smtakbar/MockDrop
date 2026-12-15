import { CONCEPT_SELECT } from "../_lib.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Server-rendered concept route. Social crawlers read Open Graph tags from this response.
// It serves the normal /concept page shell with the tags injected; the page JS reads the slug from the URL.
export async function onRequestGet({ env, request, params }) {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new URL("/concept", url.origin));
  const c = await env.DB.prepare(CONCEPT_SELECT + "WHERE c.slug = ?").bind(params.slug).first();
  if (!c) {
    return new Response(await shell.text(), {
      status: 404, headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }
  const title = c.title + " | Unofficial " + c.product_name + " concept | MockDrop";
  const desc = "Estimate: " + c.headline_estimate + ". Unofficial concept. Not affiliated with or endorsed by " + c.product_name + ".";
  const image = url.origin + (c.after_image_path || c.before_image_path || "");
  const page = url.origin + "/c/" + c.slug;
  const tags =
    '<meta property="og:type" content="website">' +
    '<meta property="og:site_name" content="MockDrop">' +
    '<meta property="og:title" content="' + esc(c.title + " (unofficial " + c.product_name + " concept)") + '">' +
    '<meta property="og:description" content="' + esc(desc) + '">' +
    '<meta property="og:url" content="' + esc(page) + '">' +
    '<meta property="og:image" content="' + esc(image) + '">' +
    '<meta property="og:image:alt" content="' + esc("Current and concept screens for " + c.title) + '">' +
    '<meta name="twitter:card" content="summary_large_image">' +
    '<meta name="twitter:title" content="' + esc(c.title) + '">' +
    '<meta name="twitter:description" content="' + esc(desc) + '">' +
    '<meta name="twitter:image" content="' + esc(image) + '">' +
    '<link rel="canonical" href="' + esc(page) + '">';
  const rewritten = new HTMLRewriter()
    .on("title", { element(e) { e.setInnerContent(title); } })
    .on("meta[name=description]", { element(e) { e.setAttribute("content", desc); } })
    .on("head", { element(e) { e.append(tags, { html: true }); } })
    .transform(new Response(shell.body, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  const headers = new Headers(rewritten.headers);
  headers.set("Cache-Control", "public, max-age=60");
  return new Response(rewritten.body, { headers });
}
