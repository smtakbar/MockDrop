# Concepts live here

`concepts.json` is the source of truth for concepts. To add one, add an object at the end and push to main. No database step is needed.

Fields: `id` (next unused whole number, never reused, never changed: votes and reports are linked to it), `slug` (lowercase, dashes, never changed), `product` (blinkit, zepto or swiggy-instamart), `title`, `description` (2 sentences), `image` (path under /assets/concepts/), `headline_estimate`, `assumptions` (list of lines, each shown in the Assumptions block), `status` (open, under_review, shipped, archived).

Run `npm test` before pushing: it checks ids, slugs, products, statuses, images and dashes.
