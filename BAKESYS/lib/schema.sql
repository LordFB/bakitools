-- BAKESYS schema. Single source of truth for both BAKESYS and labelgen.
-- Money is stored as integer cents everywhere; never floats.
-- All timestamps/dates are ISO strings (yyyy-mm-dd or full ISO 8601).

-- The spine. One row per sellable product.
-- id is shared with labelgen's CatalogEntry.id so a label and a product are the same thing.
CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  sku         TEXT,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku
  ON products(sku) WHERE sku IS NOT NULL AND sku <> '';

-- Labelgen's payload, stored verbatim as JSON. BAKESYS treats it as mostly opaque:
-- it reads a few fields for pricing/shelf life but never rewrites the shape.
CREATE TABLE IF NOT EXISTS label_specs (
  product_id  TEXT PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  product_doc TEXT NOT NULL,
  template_id TEXT NOT NULL DEFAULT '62-endless',
  model       TEXT NOT NULL DEFAULT 'QL-700',
  length_mm   REAL NOT NULL DEFAULT 42,
  font        TEXT NOT NULL DEFAULT 'Lato',
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id      TEXT PRIMARY KEY,
  name    TEXT NOT NULL,
  contact TEXT,
  notes   TEXT
);

-- Purchase price history. Append-only: a price change is a new row, never an UPDATE.
-- The "current" price is the newest row by valid_from for that product.
CREATE TABLE IF NOT EXISTS purchase_prices (
  id          TEXT PRIMARY KEY,
  product_id  TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  supplier_id TEXT REFERENCES suppliers(id),
  price_cents INTEGER NOT NULL,
  unit        TEXT NOT NULL DEFAULT 'stuk',
  valid_from  TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pp_product_date
  ON purchase_prices(product_id, valid_from DESC, created_at DESC);

-- Inventory tracked as batches so expiry is per-batch, not per-product.
CREATE TABLE IF NOT EXISTS stock_batches (
  id              TEXT PRIMARY KEY,
  product_id      TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lot             TEXT,
  qty_initial     REAL NOT NULL,
  qty_remaining   REAL NOT NULL,
  produced_on     TEXT,
  best_before     TEXT NOT NULL,
  date_type       TEXT NOT NULL DEFAULT 'THT',
  unit_cost_cents INTEGER,
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_batch_bb ON stock_batches(best_before);
CREATE INDEX IF NOT EXISTS idx_batch_product ON stock_batches(product_id);

-- Append-only ledger. qty_remaining on the batch is kept in step inside the same
-- transaction that writes here (see applyMovement in lib/inventory.ts).
CREATE TABLE IF NOT EXISTS stock_movements (
  id          TEXT PRIMARY KEY,
  batch_id    TEXT NOT NULL REFERENCES stock_batches(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('intake','sale','waste','adjustment')),
  qty         REAL NOT NULL,
  reason      TEXT,
  occurred_at TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_move_batch ON stock_movements(batch_id);
CREATE INDEX IF NOT EXISTS idx_move_kind_date ON stock_movements(kind, occurred_at DESC);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- --- Belegde broodjes -------------------------------------------------------
-- A parallel system: ingredients are stock that is bought, recipes are made on
-- request. Deliberately separate from products/stock_batches — an ingredient is
-- not sellable and a sandwich is never held in stock, so neither fits there.
--
-- Success is one number over a date range: sandwich revenue minus ingredient
-- spend. Ingredient cost is therefore recorded per purchase, not per gram; a
-- lot costs what it cost whether it is used up or binned.

CREATE TABLE IF NOT EXISTS ingredients (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  -- Free text, for display only: 'g', 'ml', 'stuk', 'bos'. Never used in maths.
  unit_label  TEXT NOT NULL DEFAULT 'stuk',
  supplier_id TEXT REFERENCES suppliers(id),
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingredients_active ON ingredients(active, name);

-- Reusable declaration vocabulary for labels. Kept separate from stock
-- ingredients: flour in a product declaration is not necessarily a tracked
-- sandwich-stock item, while its allergen classification is label-specific.
CREATE TABLE IF NOT EXISTS label_ingredients (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL COLLATE NOCASE UNIQUE,
  allergen    TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_label_ingredients_name
  ON label_ingredients(name COLLATE NOCASE);

-- One purchase of one ingredient. cost_cents is the whole purchase, fixed at
-- buy time — no per-unit rate is derived from it anywhere.
-- best_before mirrors stock_batches so daysUntil()/status decoration applies
-- unchanged. opened_on is the addition: a jar's clock often starts on opening.
CREATE TABLE IF NOT EXISTS ingredient_lots (
  id            TEXT PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  cost_cents    INTEGER NOT NULL,
  qty           REAL NOT NULL DEFAULT 1,
  received_on   TEXT NOT NULL,
  best_before   TEXT NOT NULL,
  opened_on     TEXT,
  -- 'open'   still usable
  -- 'used'   finished normally
  -- 'wasted' thrown away; the cost stays counted as spend
  state         TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','used','wasted')),
  note          TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lots_ingredient ON ingredient_lots(ingredient_id);
CREATE INDEX IF NOT EXISTS idx_lots_bb         ON ingredient_lots(best_before);
CREATE INDEX IF NOT EXISTS idx_lots_received   ON ingredient_lots(received_on);
CREATE INDEX IF NOT EXISTS idx_lots_state      ON ingredient_lots(state);

CREATE TABLE IF NOT EXISTS recipes (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT,
  sale_cents  INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_recipes_active ON recipes(active, name);

-- Composition only, no quantities: what is in a sandwich, for the ingredient
-- declaration and for "which recipes use the pesto that expires Thursday".
-- Cost never flows through here.
CREATE TABLE IF NOT EXISTS recipe_items (
  recipe_id     TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES ingredients(id) ON DELETE CASCADE,
  sort_order    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (recipe_id, ingredient_id)
);
CREATE INDEX IF NOT EXISTS idx_recipe_items_ingredient ON recipe_items(ingredient_id);

-- One row per order line. sale_cents is snapshotted like stock_batches.unit_cost_cents:
-- changing a recipe's price must not rewrite last month's revenue.
CREATE TABLE IF NOT EXISTS sandwich_sales (
  id          TEXT PRIMARY KEY,
  recipe_id   TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  qty         REAL NOT NULL,
  sale_cents  INTEGER NOT NULL,
  note        TEXT,
  occurred_at TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sales_recipe ON sandwich_sales(recipe_id);
CREATE INDEX IF NOT EXISTS idx_sales_date   ON sandwich_sales(occurred_at DESC);

-- --- Flyers -----------------------------------------------------------------
-- Flyergen's payload, stored verbatim as JSON like label_specs. A flyer is a
-- document, not a product: it references products/recipes by id but owns no
-- rows in either, so it lives in its own table with no foreign keys.
CREATE TABLE IF NOT EXISTS flyers (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL DEFAULT 'sandwichmenu',
  doc        TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_flyers_updated ON flyers(updated_at DESC);
