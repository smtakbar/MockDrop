import test from "node:test";
import assert from "node:assert/strict";
import { tokens, groupTexts, tagsFor, draftLabel, embed } from "../functions/_cluster.js";

const T = [
  "Add a need a bag option at checkout so I can skip a bag",
  "Please let me decline the plastic bag when I pay at checkout",
  "Show the rider live location on a map while my order is on the way",
  "Live map of the delivery rider so I can see where my order is",
  "Hidden convenience fee appears only at payment, show total earlier",
];

test("tokens drop filler words and endings", () => {
  assert.deepEqual(tokens("Ordering the bags, please"), ["order", "bag"]);
});

test("keyword grouping puts the same idea together and separates different ideas", async () => {
  const { groups, engine } = await groupTexts({}, T);
  assert.equal(engine, "keywords");
  const of = (i) => groups.findIndex((g) => g.includes(i));
  assert.equal(of(0), of(1), "bag suggestions grouped");
  assert.equal(of(2), of(3), "rider map suggestions grouped");
  assert.notEqual(of(0), of(2));
  assert.notEqual(of(4), of(0));
  assert.notEqual(of(4), of(2));
});

test("private tags are keyword based and draft label comes from the text", () => {
  assert.ok(tagsFor([T[4]]).includes("hidden-fees"));
  assert.ok(tagsFor([T[2]]).includes("delivery"));
  assert.match(draftLabel([T[0], T[1]]), /bag/);
});

test("Workers AI is optional: absent or failing falls back to keywords; present adds embedding matches", async () => {
  assert.equal(await embed({}, ["a"]), null);
  assert.equal(await embed({ AI: { run: async () => { throw new Error("down"); } } }, ["a"]), null);
  const texts = ["alpha beta", "gamma delta"]; // no shared words, so keywords keep them apart
  assert.equal((await groupTexts({}, texts)).groups.length, 2);
  const fake = { AI: { run: async () => ({ data: [[1, 0, 0], [0.99, 0.05, 0]] }) } }; // near identical embeddings
  const r = await groupTexts(fake, texts);
  assert.equal(r.groups.length, 1);
  assert.match(r.engine, /Workers AI/);
});
