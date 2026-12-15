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
