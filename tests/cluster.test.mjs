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

import { matchExisting, engineName } from "../functions/_cluster.js";

test("attaching to existing themes uses meaning when embeddings exist, keywords otherwise", () => {
  const members = ["alpha beta gamma", "completely different words here"];
  const items = ["delta epsilon zeta", "alpha beta gamma plus more"];
  // keywords only: no shared words for item 0, strong overlap for item 1
  let r = matchExisting(members, items, null);
  assert.ok(r[0].score < 0.5 && r[1].index === 0 && r[1].score >= 0.5);
  // embeddings: item 0 is a paraphrase of member 1 (near identical vectors) despite sharing no words
  const emb = [[1, 0, 0], [0, 1, 0], [0.02, 0.99, 0], [1, 0.01, 0]];
  r = matchExisting(members, items, emb);
  assert.equal(r[0].index, 1);
  assert.ok(r[0].score >= 0.75);
});

test("embed batches long lists and engine names say what happened", async () => {
  let calls = 0;
  const env = { AI: { run: async (_m, { text }) => { calls++; return { data: text.map(() => [1, 0]) }; } } };
  const { embed } = await import("../functions/_cluster.js");
  const out = await embed(env, Array.from({ length: 120 }, (_, i) => "t" + i));
  assert.equal(out.length, 120);
  assert.equal(calls, 3);
  assert.equal(engineName({}, null), "keywords");
  assert.match(engineName(env, null), /unavailable/);
  assert.match(engineName(env, out), /Workers AI/);
});
