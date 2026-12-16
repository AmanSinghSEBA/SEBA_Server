CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  format TEXT NOT NULL CHECK (format IN ('edp', 'extrait', 'attar', 'gift-box')),
  concentration_tag TEXT NOT NULL,
  notes TEXT NOT NULL,
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
  mrp_inr INTEGER NOT NULL CHECK (mrp_inr >= 0),
  categories TEXT NOT NULL,
  in_stock INTEGER NOT NULL DEFAULT 1 CHECK (in_stock IN (0, 1)),
  image_key TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_format ON products (format);
CREATE INDEX IF NOT EXISTS idx_products_in_stock ON products (in_stock);
