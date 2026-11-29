-- Torus KiranaOS Shared Schema (SQLite WAL & Cloudflare D1 compatible)

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  whatsapp_phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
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
  gst_rate REAL NOT NULL DEFAULT 5,
  hsn_code TEXT NOT NULL DEFAULT '',
  barcode TEXT NOT NULL DEFAULT '',
  fridge_id INTEGER DEFAULT NULL,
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
  phone_country_code TEXT NOT NULL DEFAULT '+91',
  phone_number TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  gstin TEXT NOT NULL DEFAULT '',
  khata_balance REAL NOT NULL DEFAULT 0,
  credit_limit REAL NOT NULL DEFAULT 5000,
  last_transaction_at TEXT DEFAULT NULL,
  archived INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT DEFAULT NULL,
  archive_exempt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shop_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name TEXT NOT NULL DEFAULT 'Torus Retail Mart',
  gstin TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  state_name TEXT NOT NULL DEFAULT 'Maharashtra (27)',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS store_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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

CREATE TABLE IF NOT EXISTS crm_deals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
  customer_name TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'new',
  expected_revenue REAL NOT NULL DEFAULT 0,
  probability INTEGER NOT NULL DEFAULT 25,
  priority TEXT NOT NULL DEFAULT 'medium',
  expected_close_date TEXT DEFAULT NULL,
  notes TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sales_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'quotation',
  items_json TEXT NOT NULL DEFAULT '[]',
  subtotal REAL NOT NULL DEFAULT 0,
  tax_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT NOT NULL UNIQUE,
  sales_order_id INTEGER DEFAULT NULL REFERENCES sales_orders(id),
  customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'posted',
  items_json TEXT NOT NULL DEFAULT '[]',
  subtotal REAL NOT NULL DEFAULT 0,
  cgst_amount REAL NOT NULL DEFAULT 0,
  sgst_amount REAL NOT NULL DEFAULT 0,
  total_amount REAL NOT NULL DEFAULT 0,
  amount_paid REAL NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  paid_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS stock_moves (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL,
  move_type TEXT NOT NULL,
  sku_id INTEGER NOT NULL REFERENCES skus(id) ON DELETE CASCADE,
  sku_name TEXT NOT NULL,
  qty_delta REAL NOT NULL,
  location_from TEXT NOT NULL,
  location_to TEXT NOT NULL,
  reason TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_batches_sku_expiry ON inventory_batches(sku_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_tx_created ON transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_skus_supplier ON skus(supplier_id);
CREATE INDEX IF NOT EXISTS idx_crm_deals_stage ON crm_deals(stage);
CREATE INDEX IF NOT EXISTS idx_sales_orders_status ON sales_orders(status);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);

CREATE TABLE IF NOT EXISTS cctv_cameras (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  stream_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'demo',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cctv_zones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
  category TEXT DEFAULT NULL,
  x REAL NOT NULL,
  y REAL NOT NULL,
  w REAL NOT NULL,
  h REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS cctv_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id) ON DELETE CASCADE,
  zone_id INTEGER DEFAULT NULL REFERENCES cctv_zones(id),
  track_label TEXT NOT NULL,
  event_type TEXT NOT NULL,
  dwell_seconds INTEGER NOT NULL DEFAULT 0,
  sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
  sku_name TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cctv_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  camera_id INTEGER NOT NULL REFERENCES cctv_cameras(id),
  zone_id INTEGER DEFAULT NULL REFERENCES cctv_zones(id),
  track_label TEXT NOT NULL,
  sku_id INTEGER DEFAULT NULL REFERENCES skus(id),
  sku_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  reason TEXT NOT NULL,
  transaction_id INTEGER DEFAULT NULL REFERENCES transactions(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_cctv_events_created ON cctv_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cctv_alerts_status ON cctv_alerts(status, created_at DESC);

CREATE TABLE IF NOT EXISTS employees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS employee_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS fridges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  target_min REAL NOT NULL,
  target_max REAL NOT NULL,
  temperature_c REAL NOT NULL,
  door_open INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'chiller',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  record_type TEXT NOT NULL,
  record_id INTEGER NOT NULL,
  customer_id INTEGER DEFAULT NULL REFERENCES khata_customers(id),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  delivery_mode TEXT NOT NULL DEFAULT 'demo_simulated',
  status TEXT NOT NULL DEFAULT 'sent',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_employee_logs_created ON employee_logs(created_at DESC);
