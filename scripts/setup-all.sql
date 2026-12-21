CREATE TABLE product (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'quick-commerce',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE theme (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES product(id),
  label TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE concept (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES product(id),
  theme_id INTEGER REFERENCES theme(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  before_image_path TEXT,
  after_image_path TEXT,
  headline_estimate TEXT NOT NULL,
  estimate_assumptions TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','under_review','shipped','archived')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_concept_product ON concept(product_id);

CREATE TABLE suggestion (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES product(id),
  what TEXT NOT NULL,
  why TEXT NOT NULL,
  theme_id INTEGER REFERENCES theme(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE vote (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_type TEXT NOT NULL CHECK (target_type IN ('concept','theme')),
  target_id INTEGER NOT NULL,
  device_hash TEXT NOT NULL,
  value INTEGER NOT NULL CHECK (value IN (1,-1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (target_type, target_id, device_hash)
);

CREATE TABLE flag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concept_id INTEGER NOT NULL REFERENCES concept(id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE stat_daily (
  day TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('visit','concept_view','vote','suggestion')),
  concept_id INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric, concept_id)
);

CREATE TABLE rate_limit (
  key_hash TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_hash, window_start)
);

INSERT INTO product (slug, name) VALUES
  ('blinkit', 'Blinkit'),
  ('zepto', 'Zepto'),
  ('swiggy-instamart', 'Swiggy Instamart');

INSERT INTO concept (slug, product_id, title, description, before_image_path, after_image_path, headline_estimate, estimate_assumptions, status) VALUES
('blinkit-bag-option',
 (SELECT id FROM product WHERE slug='blinkit'),
 'Add a "Need a bag?" option at checkout',
 'Blinkit''s checkout already asks about the doorbell. A "Need a bag?" toggle next to it would let customers skip a bag they do not need, which cuts bag costs and plastic waste.',
 NULL,
 '/assets/concepts/blinkit-bag-option-comparison.png',
 'One fewer bag packed for every order that opts out',
 'Assumes each order is currently packed in one bag. Not verified.
Bags avoided = orders that opt out x 1. This is arithmetic only.
No rupee or plastic-weight figure is claimed, because bag cost and weight are not known from a verified source.
The share of customers who would opt out is unknown. Votes on this site do not measure it.',
 'open'),
('instamart-upfront-cart-breakdown',
 (SELECT id FROM product WHERE slug='swiggy-instamart'),
 'Upfront All-Inclusive Cart Fee Breakdown',
 'Displays an expanded, itemized summary of handling fees, surge charges, and GST directly above the primary checkout button, before payment selection. Reduces last-second sticker shock at the payment step and support disputes over unexpected charges.',
 NULL,
 '/assets/concepts/instamart-upfront-cart-breakdown-comparison.png',
 'Prevents about 240,000 abandoned checkouts per month',
 'Assumes 20 million cart-to-payment transitions per month.
Assumes a 12% baseline drop-off triggered by unexpected fees at the final step.
Assumes a 10% relative recovery from upfront price transparency.
Calculation: 20,000,000 x 12% x 10% = 240,000.
These inputs are assumptions chosen by MockDrop. They are not company data and have not been verified.
Fee amounts shown in the image are illustrative, not real Instamart charges.',
 'open');

ALTER TABLE concept ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
ALTER TABLE flag ADD COLUMN device_hash TEXT;
CREATE UNIQUE INDEX idx_flag_device ON flag(concept_id, device_hash);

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
