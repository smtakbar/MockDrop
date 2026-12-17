# Concepts live here

`concepts.json` is the source of truth for concepts. To add one, add an object at the end and push to main. No database step is needed.

Fields: `id` (next unused whole number, never reused, never changed: votes and reports are linked to it), `slug` (lowercase, dashes, never changed), `product` (a slug from `products.json`), `title`, `description` (2 sentences), `image` (path under /assets/concepts/), `headline_estimate`, `assumptions` (list of lines, each shown in the Assumptions block), `status` (open, under_review, shipped, archived).

Run `npm test` before pushing: it checks ids, slugs, products, statuses, images and dashes.

A concept for a new company: first add `{ "slug": "...", "name": "..." }` to `products.json` (slug lowercase with dashes, never changed), then add the concept. The home page, product page, suggestion form and Most wanted pick it up automatically. No database step.
