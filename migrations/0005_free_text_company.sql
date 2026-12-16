-- Suggestions now take a free-text company name. product_id becomes optional (set when the name matches a supported product).
CREATE TABLE suggestion_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER REFERENCES product(id),
  company_name TEXT,
  what TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  theme_id INTEGER REFERENCES theme(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO suggestion_new (id, product_id, company_name, what, why, theme_id, created_at)
  SELECT s.id, s.product_id, p.name, s.what, s.why, s.theme_id, s.created_at FROM suggestion s LEFT JOIN product p ON p.id = s.product_id;
DROP TABLE suggestion;
ALTER TABLE suggestion_new RENAME TO suggestion;
