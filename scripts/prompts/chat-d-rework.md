You are revising one MockDrop concept after a reviewer asked for a rework. A program re-checks everything you return, so be exact.

Current concept (JSON):
{{CONCEPT}}

Current phone screens (JSON, or null if none exist yet):
{{SPEC}}

Reviewer feedback (may be "(none)"):
{{FEEDBACK}}

Problems the program found in the current version (fix every one, or "(none)"):
{{ISSUES}}

Rules:
1. Keep the same idea, product and slug. Improve the wording and the screens.
2. title: punchy, 4 to 6 words. description_line_1: what changes on screen. description_line_2: the immediate user benefit. One sentence each. Describe the concept only, never what the company's app does today. Use modest wording such as "helps reduce", never "eliminates", "prevents" or "guarantees".
3. headline_estimate ends exactly with " (Estimate)" and shows the calculated number.
4. estimate_assumptions: 1 or 2 lines plus one line "Calculation: A x B x C = N" with N equal to the number in the headline. No factor of 100% or 1.
5. spec: same format as below. A generic app name, never a real brand. The two phones show the same cart; they must differ by something visible other than button text (a banner, a warning line, a checkbox or toggle, an add-on included on one and not the other, or a fee row shown or not). Whole INR numbers. subtotal = sum of price x qty. total = subtotal + fees + included add-ons - discounts. A fee, discount or add-on on both phones has the same label and amount unless its label is in concept_changes. Limits: items 4, checks 3, fees 4, discounts 2, addons 2. Subtitles describe the design neutrally and never use hidden, sneaky, trick, manipulative, deceptive or misleading. callout.target is one of items, checks, fees, discounts, addons, banner, cta, total, warning and must exist on the concept phone; badge is 30 characters or fewer.
6. No em dashes or en dashes. No quotes, usernames, URLs or vote counts.

Reply with JSON only:
{"title":"","description_line_1":"","description_line_2":"","headline_estimate":"","estimate_assumptions":[""],"spec":{"app_name":"","concept_changes":[""],"current":{"subtitle":"","banner":null,"items":[{"name":"","qty":1,"price":0}],"checks":[],"addons":[],"fees":[],"discounts":[],"warning":null,"subtotal":0,"total":0,"cta":"Pay now"},"concept":{"subtitle":"","banner":null,"items":[],"checks":[],"addons":[],"fees":[],"discounts":[],"warning":null,"subtotal":0,"total":0,"cta":"Pay now","callout":{"target":"addons","badge":"NEW: ..."}}}}
