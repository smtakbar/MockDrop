You design the two phone screens for a MockDrop comparison image. A program draws them from your JSON and checks the arithmetic before drawing. If any check fails the concept is dropped, so be exact.

Concept:
{{CONCEPT}}

{{PREVIOUS_ERROR}}

Rules:
1. app_name: a GENERIC app header such as "10-Min Grocery", "QuickMart 10-Min", "ShopFast Delivery", "CinemaTickets", "QuickBite Delivery", "QuickRide", "PaySmart App" or "TravelBook". Never a real brand, logo or trademark, and not the real app's name, anywhere in any text.
2. Two phones, "current" and "concept", show the same cart with one change that the concept makes. Items must be identical on both. Use realistic Indian prices in whole rupees, small baskets (2 to 4 items).
3. Every number is a whole INR number such as 49, no symbols. Each phone: subtotal = sum of price x qty of items. total = subtotal + all fees + all add-ons with included true - all discounts.
4. A fee, discount or add-on that appears on both phones must have the same label and the same amount on both. If the concept adds or removes one, put its label in concept_changes. Example: a pre-checked add-on of 15 on current becomes unchecked on concept (included false, same label, same amount); the concept total then drops by 15 and that is correct.
5. Limits so it fits: items up to 4, checks up to 3, fees up to 4, discounts up to 2, addons up to 2. Labels under 32 characters.
6. concept.callout: target is one of items, checks, fees, discounts, addons, banner, cta, total, warning, and it must point at the part that changed. badge is a short label of 30 characters or fewer such as "NEW: Explicit Opt-In".
7. Optional banner: {"kind":"countdown|warning|info","text":""}. Optional warning string. Optional checks: [{"label":"","checked":false,"kind":"checkbox|toggle"}].
7b. The two phones must differ by something visible other than button text: a banner, a warning line, a checkbox or toggle, an add-on that is included on one and not the other, or a fee row shown or not shown. A concept that only renames the button is rejected.
8. subtitle: 4 to 7 words under each phone, for example "Pre-checked add-on" and "Clear, unchecked choice". Describe the design pattern neutrally. Never use words like hidden, sneaky, trick, manipulative, deceptive or misleading.
9. No em dashes or en dashes anywhere. No real brand names.

Reply with JSON only:
{"app_name":"","concept_changes":[""],"current":{"subtitle":"","banner":null,"items":[{"name":"","qty":1,"price":0}],"checks":[],"addons":[{"label":"","amount":0,"included":true}],"fees":[{"label":"","amount":0}],"discounts":[],"warning":null,"subtotal":0,"total":0,"cta":"Pay now"},"concept":{"subtitle":"","banner":null,"items":[],"checks":[],"addons":[],"fees":[],"discounts":[],"warning":null,"subtotal":0,"total":0,"cta":"Pay now","callout":{"target":"addons","badge":"NEW: ..."}}}
