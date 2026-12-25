// Re-renders a comparison PNG from a hand-kept spec in scripts/specs/<slug>.json, after the same math and wording checks
// the discovery pipeline uses. Usage: node scripts/render-spec.mjs <slug>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { validateSpec } from "./lib/discover-lib.mjs";
import { renderComparison } from "./lib/render.mjs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const slug = process.argv[2];
if (!slug) { console.error("Usage: node scripts/render-spec.mjs <slug>"); process.exit(2); }
const spec = JSON.parse(readFileSync(join(ROOT, "scripts/specs", slug + ".json"), "utf8"));
const errs = validateSpec(spec);
if (errs.length) { console.error("Spec failed checks:\n- " + errs.join("\n- ")); process.exit(1); }
const out = join(ROOT, "public/assets/concepts", slug + "-comparison.png");
await renderComparison(spec, out);
console.log("wrote " + out);
