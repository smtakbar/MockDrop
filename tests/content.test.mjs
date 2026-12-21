// Checks content/concepts.json before it ships. Run with npm test.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const concepts = JSON.parse(readFileSync(new URL("../content/concepts.json", import.meta.url), "utf8"));
const products = JSON.parse(readFileSync(new URL("../content/products.json", import.meta.url), "utf8"));
const PRODUCTS = products.map((p) => p.slug);
const STATUS = ["open", "under_review", "shipped", "archived"];

test("concepts.json is valid", () => {
  assert.ok(Array.isArray(concepts) && concepts.length >= 1);
  const ids = new Set(), slugs = new Set();
  for (const c of concepts) {
    assert.ok(Number.isInteger(c.id) && c.id > 0, "id " + c.slug);
    assert.ok(!ids.has(c.id), "duplicate id " + c.id); ids.add(c.id);
    assert.match(c.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(!slugs.has(c.slug), "duplicate slug " + c.slug); slugs.add(c.slug);
    assert.ok(PRODUCTS.includes(c.product), "product " + c.product);
    assert.ok(STATUS.includes(c.status), "status " + c.status);
    for (const f of ["title", "description", "headline_estimate"]) assert.ok(typeof c[f] === "string" && c[f].length > 5, f + " " + c.slug);
    assert.ok(Array.isArray(c.assumptions) && c.assumptions.length >= 1 && c.assumptions.every((a) => typeof a === "string" && a.trim() && !a.includes("\n")), "assumptions " + c.slug);
    assert.ok(c.image.startsWith("/assets/concepts/") && existsSync(new URL("../public" + c.image, import.meta.url)), "image exists " + c.slug);
  }
});

test("what-if models match the headline number", () => {
  for (const c of concepts) {
    if (!c.model) continue;
    assert.ok(c.model.inputs.length >= 1 && c.model.result_label);
    let r = 1;
    for (const i of c.model.inputs) {
      assert.ok(["count", "percent"].includes(i.kind) && i.value > 0, c.slug);
      r *= i.kind === "percent" ? i.value / 100 : i.value;
    }
    assert.equal(Math.round(r), c.model.base_result, "base_result " + c.slug);
    const nums = (c.headline_estimate.match(/[\d,]+/g) || []).map((n) => Number(n.replace(/,/g, "")));
    assert.ok(nums.includes(c.model.base_result), "headline shows the modelled number for " + c.slug);
  }
});

test("products.json is valid", () => {
  const slugs = new Set();
  for (const p of products) {
    assert.match(p.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(!slugs.has(p.slug), "duplicate product " + p.slug); slugs.add(p.slug);
    assert.ok(typeof p.name === "string" && p.name.trim().length >= 2);
  }
  for (const slug of ["blinkit", "zepto", "swiggy-instamart"]) assert.ok(slugs.has(slug), "keep " + slug);
});

test("ids only grow: the three original concepts keep their ids", () => {
  const byslug = Object.fromEntries(concepts.map((c) => [c.slug, c.id]));
  assert.equal(byslug["blinkit-bag-option"], 1);
  assert.equal(byslug["instamart-upfront-cart-breakdown"], 2);
  assert.equal(byslug["zepto-opt-in-pass-selection"], 3);
  assert.equal(byslug["flipkart-obd-pre-otp-checklist"], 4);
  assert.equal(byslug["bookmyshow-all-inclusive-seat-pricing"], 5);
  assert.equal(byslug["ola-instant-cancellation-waiver"], 6);
});

test("no em or en dashes in concept text", () => {
  assert.ok(!/[\u2013\u2014]/.test(readFileSync(new URL("../content/concepts.json", import.meta.url), "utf8") + readFileSync(new URL("../content/products.json", import.meta.url), "utf8")));
});
