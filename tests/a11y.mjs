// Automated accessibility check (axe-core) at phone and desktop widths. Needs the dev server and playwright.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axeSrc = readFileSync(new URL("../node_modules/axe-core/axe.min.js", import.meta.url), "utf8");
const BASE = process.env.BASE || "http://localhost:8788";
const pages = ["/", "/product?p=blinkit", "/c/blinkit-bag-option", "/c/instamart-upfront-cart-breakdown", "/submit", "/most-wanted", "/about", "/admin"];
const b = await chromium.launch();
let bad = 0;
for (const width of [360, 1280]) {
  const page = await b.newPage({ viewport: { width, height: 800 } });
  for (const path of pages) {
    await page.goto(BASE + path);
    await page.waitForTimeout(800);
    await page.addScriptTag({ content: axeSrc });
    const r = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] }));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    console.log(width, path, "violations:", r.violations.length, overflow ? "HORIZONTAL SCROLL" : "");
    for (const v of r.violations) console.log("  -", v.id, v.impact, v.help, v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | "));
    bad += r.violations.length + (overflow ? 1 : 0);
  }
}
await b.close();
process.exit(bad ? 1 : 0);
