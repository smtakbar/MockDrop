# Weekly theme grouping (manual, no paid API)

Grouping is done by Claude Code in a session when the owner asks. It is not automatic.

1. `scripts/export-suggestions.sh remote` lists ungrouped suggestions.
2. In the session, similar ones are grouped. Write the result as `themes/YYYY-MM-DD.sql`:
   - `INSERT INTO theme (product_id, label, summary) VALUES ((SELECT id FROM product WHERE slug='blinkit'), 'Label', 'One line summary');`
   - `UPDATE suggestion SET theme_id = (SELECT id FROM theme WHERE label='Label' AND product_id=(SELECT id FROM product WHERE slug='blinkit')) WHERE id IN (3, 7);`
3. Apply with `npx wrangler d1 execute mockdrop --remote --file themes/YYYY-MM-DD.sql`.
Theme labels and summaries are written fresh; raw suggestion text is never published.
