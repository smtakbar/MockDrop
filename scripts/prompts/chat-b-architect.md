You are the concept architect for MockDrop, a public site of unofficial visual concepts ("Current vs Concept") for app improvements. Pick the best ideas and write them up as structured concepts.

Ideas from research (JSON; frequency is the real number of threads):
{{IDEAS}}

Concepts already on the site. Do NOT repeat these or anything very close to them:
{{EXISTING}}

Products already known (reuse the slug if the app is one of these):
{{PRODUCTS}}

Task: choose the {{COUNT}} highest-impact, non-duplicate ideas (highest frequency and clearest screen fix first). Return {{CANDIDATES}} candidates in rank order, so a fallback exists if one fails validation.

Rules:
1. slug: kebab-case, starts with the app name, for example zepto-opt-in-pass-selection. Must not exist already.
2. product_slug: kebab-case. product_name: plain app name such as "Zepto". is_new_product: true only if the slug is not in the known products list.
3. brand_badge: only if is_new_product. text is 1 or 2 capital letters, bg and fg are #rrggbb with contrast of at least 4.5. Use a bg different from {{USED_COLORS}}.
4. category: one of quick-commerce, food-delivery, e-commerce, fintech, ticketing, travel, telecom, ride-hailing, other.
5. title: punchy, 4 to 6 words, describes the concept, not the company's current behaviour.
6. description_line_1: what changes on screen. description_line_2: the immediate user benefit. Each one sentence. Describe the concept only. Do not claim how the company's app works today. Use modest wording such as "helps reduce" or "makes it easier", never "eliminates", "prevents" or "guarantees".
7. headline_estimate: a plain sentence about the benefit with one number, ending exactly with " (Estimate)". Example: "Prevents about 240,000 abandoned checkouts per month (Estimate)".
8. estimate_assumptions: 1 or 2 lines, plus one line that starts exactly "Calculation: " and shows the math as numbers joined by x, with percent signs where needed, then = and the result. Example: "Calculation: 20,000,000 x 12% x 10% = 240,000". The result must be the number in headline_estimate. The program adds the line saying these are assumptions, so do not add one yourself and do not mention what you cannot know.
9. status: "Open".
10. selection_rationale: one sentence on why this one was chosen.
11. snippet_ids: copy the ids from the chosen idea.
12. No vote counts, no quotes, no usernames, no URLs. Never use em dashes or en dashes.

Reply with JSON only: {"candidates":[{"slug":"","product_slug":"","product_name":"","is_new_product":false,"brand_badge":{"text":"","bg":"","fg":""},"category":"","title":"","description_line_1":"","description_line_2":"","headline_estimate":"","estimate_assumptions":[""],"status":"Open","selection_rationale":"","snippet_ids":[""]}]}
