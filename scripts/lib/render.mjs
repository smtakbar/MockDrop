// Draws the comparison PNG from a validated spec with Playwright. No image models.
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const TEMPLATE = join(dirname(fileURLToPath(import.meta.url)), "..", "templates", "comparison-frame.html");

export async function renderComparison(spec, outPath) {
  let chromium;
  try { ({ chromium } = require("playwright")); } catch { throw new Error("playwright is not installed. Run: npm i --no-save playwright && npx playwright install chromium"); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1344, height: 756 }, deviceScaleFactor: 2 });
    await page.goto(pathToFileURL(TEMPLATE).href);
    const overflow = await page.evaluate((s) => window.renderSpec(s), spec);
    if (overflow.some(Boolean)) throw new Error("content does not fit the " + (overflow[0] ? "CURRENT" : "CONCEPT") + " phone; use fewer or shorter rows");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: outPath, clip: { x: 0, y: 0, width: 1344, height: 756 } });
  } finally { await browser.close(); }
}
