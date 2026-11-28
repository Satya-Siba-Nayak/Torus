-- Torus KiranaOS Shared Schema (SQLite WAL & Cloudflare D1 compatible)

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  category TEXT NOT NULL,
  lead_time_days INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skus (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  hinglish_aliases TEXT NOT NULL DEFAULT '[]',
  category TEXT NOT NULL,
  base_unit TEXT NOT NULL,
  selling_price REAL NOT NULL,
  cost_price REAL NOT NULL,
  reorder_point REAL NOT NULL DEFAULT 5,
  reorder_qty REAL NOT NULL DEFAULT 12,
  default_shelf_life_days INTEGER NOT NULL DEFAULT 180,
  units_per_patta INTEGER DEFAULT NULL,
  units_per_peti INTEGER DEFAULT NULL,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  last_sold_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventory_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id INTEGER NOT NULL REFERENCES skus(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL,
  qty_remaining REAL NOT NULL,
  qty_initial REAL NOT NULL,
  cost_price REAL NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  expiry_date TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'seed',
  notes TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS khata_customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  khata_balance REAL NOT NULL DEFAULT 0,
  credit_limit REAL NOT NULL DEFAULT 5000,
  last_transaction_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_type TEXT NOT NULL,
  customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
  total_amount REAL NOT NULL DEFAULT 0,
  transcript TEXT DEFAULT NULL,
  summary TEXT NOT NULL,
  items_json TEXT NOT NULL DEFAULT '[]',
  confidence_flags_json TEXT NOT NULL DEFAULT '[]',
  undone INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS restock_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  status TEXT NOT NULL DEFAULT 'draft',
  items_json TEXT NOT NULL DEFAULT '[]',
  whatsapp_message TEXT NOT NULL,
  estimated_total REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_batches_sku_expiry ON inventory_batches(sku_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_tx_created ON transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_skus_supplier ON skus(supplier_id);
