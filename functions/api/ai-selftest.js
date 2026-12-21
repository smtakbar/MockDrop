import { allow, noStore } from "../_lib.js";
import { embed, vecCosine } from "../_cluster.js";

// TEMPORARY calibration endpoint. Uses fixed sentences only (no user input), 5 calls per hour per network. To be removed.
const PAIRS = [
  ["Add a need a bag option at checkout so I can skip a bag", "Please let me decline the plastic bag when I pay at checkout", "same"],
  ["Show the rider live location on a map while my order is on the way", "Live map of the delivery rider so I can see where my order is", "same"],
  ["Hidden convenience fee appears only at payment, show total earlier", "Show the full price including all fees before I pay", "same"],
  ["Add a need a bag option at checkout so I can skip a bag", "Show the rider live location on a map while my order is on the way", "different"],
  ["Hidden convenience fee appears only at payment, show total earlier", "Add a dark mode to the whole app", "different"],
  ["Let me choose a delivery time slot", "Let me decline the plastic bag when I pay at checkout", "different"],
];
export async function onRequestGet({ env, request }) {
  if (!(await allow(env, "aiselftest:" + (request.headers.get("CF-Connecting-IP") || "x"), 5, 3600))) return Response.json({ error: "slow down" }, { status: 429 });
  if (!env.AI) return Response.json({ ai: false }, { headers: noStore });
  const texts = PAIRS.flatMap((p) => [p[0], p[1]]);
  const e = await embed(env, texts);
  if (!e) return Response.json({ ai: true, ok: false }, { headers: noStore });
  return Response.json({ ai: true, ok: true, dims: e[0].length, results: PAIRS.map((p, i) => ({ kind: p[2], cosine: +vecCosine(e[2 * i], e[2 * i + 1]).toFixed(3) })) }, { headers: noStore });
}
