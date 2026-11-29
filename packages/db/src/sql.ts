export const SCHEMA_SQL = `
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
`;

export const SEED_SQL = `
DELETE FROM email_logs;
DELETE FROM employee_logs;
DELETE FROM employees;
DELETE FROM fridges;
DELETE FROM cctv_alerts;
DELETE FROM cctv_events;
DELETE FROM cctv_zones;
DELETE FROM cctv_cameras;
DELETE FROM stock_moves;
DELETE FROM invoices;
DELETE FROM sales_orders;
DELETE FROM crm_deals;
DELETE FROM restock_orders;
DELETE FROM transactions;
DELETE FROM inventory_batches;
DELETE FROM skus;
DELETE FROM khata_customers;
DELETE FROM suppliers;

INSERT INTO suppliers (id, name, contact_name, whatsapp_phone, category, lead_time_days) VALUES
  (1, 'Mahavir Dairy & Bakery Distributors', 'Rajesh Agarwal', '+919820112233', 'Dairy & Bakery', 1),
  (2, 'Shree Ganesh Kirana & Staples Wholesale', 'Suresh Bansal', '+919811445566', 'Staples & Grains', 1),
  (3, 'Balaji FMCG Agencies', 'Vikram Mehta', '+919833778899', 'FMCG & Packaged', 2),
  (4, 'Metro Cold Drinks Depot', 'Imran Khan', '+919845990011', 'Beverages', 1),
  (5, 'Sahyadri Fresh Organic & Cold Chain', 'Prakash Joshi', '+919822556677', 'Dairy & Gourmet', 1),
  (6, 'Deccan Personal & Home Care Wholesale', 'Neha Kulkarni', '+919860334455', 'Personal & Home Care', 2);

INSERT INTO skus (
  id, sku_code, name, hinglish_aliases, category, base_unit,
  selling_price, cost_price, gst_rate, hsn_code, reorder_point, reorder_qty,
  default_shelf_life_days, units_per_patta, units_per_peti, supplier_id, last_sold_at
) VALUES
  (1,  'MLK-AMUL-500', 'Amul Taaza Toned Milk 500ml', '["amul milk","amul doodh","taaza doodh","doodh","milk","amul taaza","thaili doodh"]', 'Dairy', 'pouch', 28, 25, 0, '0401', 12, 24, 3, NULL, 24, 1, datetime('now', '-2 hours')),
  (2,  'MLK-MD-1000',  'Mother Dairy Full Cream Milk 1L', '["mother dairy","full cream doodh","full cream milk","md milk","bada doodh"]', 'Dairy', 'pouch', 68, 62, 0, '0401', 6, 12, 3, NULL, 12, 1, datetime('now', '-4 hours')),
  (3,  'BRD-BRIT-400', 'Britannia Brown Bread 400g', '["bread","brown bread","britannia bread","double roti"]', 'Bakery', 'loaf', 50, 42, 0, '1905', 6, 12, 4, NULL, 10, 1, datetime('now', '-5 hours')),
  (4,  'BTR-AMUL-100', 'Amul Pasteurised Butter 100g', '["butter","amul butter","makkhan","amul makkhan"]', 'Dairy', 'pack', 60, 52, 5, '0405', 6, 12, 90, NULL, 20, 1, datetime('now', '-1 day')),
  (5,  'EGG-FARM-001', 'Fresh Farm White Eggs', '["egg","eggs","anda","ande","anday"]', 'Dairy', 'pcs', 7, 5.5, 0, '0407', 24, 60, 12, NULL, 30, 1, datetime('now', '-3 hours')),
  (6,  'ATT-AASH-5KG', 'Aashirvaad Shudh Chakki Atta 5kg', '["atta","aashirvaad atta","gehun atta","chakki atta","flour"]', 'Staples', 'bag', 245, 215, 5, '1101', 5, 10, 90, NULL, 4, 2, datetime('now', '-6 hours')),
  (7,  'OIL-FORT-1L',  'Fortune Sunlite Refined Oil 1L', '["oil","tel","fortune oil","refined oil","sunlite oil","cooking oil"]', 'Staples', 'pouch', 135, 120, 5, '1512', 8, 16, 180, NULL, 12, 2, datetime('now', '-3 hours')),
  (8,  'SLT-TATA-1KG', 'Tata Salt Iodised 1kg', '["namak","tata namak","salt","tata salt"]', 'Staples', 'pack', 28, 24, 0, '2501', 8, 20, 365, NULL, 25, 2, datetime('now', '-1 day')),
  (9,  'RIC-IG-LOOSE', 'India Gate Basmati Rice (Loose)', '["chawal","basmati","basmati rice","rice","india gate chawal"]', 'Grains', 'kg', 120, 98, 5, '1006', 8, 25, 180, NULL, 25, 2, datetime('now', '-4 hours')),
  (10, 'DAL-TOOR-LSE', 'Toor Dal Arhar (Loose)', '["toor dal","arhar dal","dal","daal","tuvar dal"]', 'Grains', 'kg', 160, 136, 5, '0713', 6, 20, 180, NULL, 25, 2, datetime('now', '-7 hours')),
  (11, 'SUG-CHNI-LSE', 'Refined Sugar / Cheeni (Loose)', '["cheeni","chini","sugar","shakkar"]', 'Staples', 'kg', 46, 40, 5, '1701', 10, 25, 365, NULL, 50, 2, datetime('now', '-2 hours')),
  (12, 'NOD-MAG-70G',  'Maggi 2-Minute Masala Noodles 70g', '["maggi","maggie","noodles","masala maggi"]', 'Snacks', 'pack', 14, 12, 5, '1902', 15, 48, 270, 6, 24, 3, datetime('now', '-1 hour')),
  (13, 'BIS-PARL-100', 'Parle-G Gold Biscuits 100g', '["parle","parle g","parleg","biscuit","biskut"]', 'Snacks', 'pack', 10, 8.5, 5, '1905', 12, 48, 180, 12, 24, 3, datetime('now', '-2 hours')),
  (14, 'SHM-CLNC-SCH', 'Clinic Plus Shampoo Sachet 6ml', '["clinic plus","shampoo","shampoo sachet","shampoo patta"]', 'Personal Care', 'sachet', 2, 1.5, 5, '3305', 32, 64, 365, 16, 160, 3, datetime('now', '-1 day')),
  (15, 'ENO-LEMN-SCH', 'Eno Lemon Fruit Salt Sachet', '["eno","eno sachet","eno patta","fruit salt"]', 'OTC', 'sachet', 10, 8, 5, '3004', 12, 30, 365, 6, 60, 3, datetime('now', '-2 days')),
  (16, 'TEA-TATA-250', 'Tata Tea Gold 250g', '["chai","chai patti","tata tea","tea","tata tea gold"]', 'Beverages', 'pack', 165, 142, 5, '0902', 6, 12, 365, NULL, 20, 2, datetime('now', '-5 hours')),
  (17, 'DET-SURF-1KG', 'Surf Excel Quick Wash 1kg', '["surf","surf excel","detergent","washing powder","sarf"]', 'Household', 'pack', 140, 122, 18, '3402', 5, 10, 365, NULL, 12, 3, datetime('now', '-1 day')),
  (18, 'BEV-THUM-750', 'Thums Up Cold Drink 750ml', '["thums up","thumbs up","cold drink","thanda","bottle"]', 'Beverages', 'bottle', 42, 34, 40, '2202', 12, 24, 150, NULL, 12, 4, datetime('now', '-3 hours')),
  (19, 'SPC-QUIN-500', 'Organic Quinoa Flakes 500g', '["quinoa","quinoa flakes","organic quinoa"]', 'Gourmet', 'pack', 250, 205, 5, '1104', 2, 6, 240, NULL, 12, 3, datetime('now', '-42 days')),
  (20, 'SPC-PICK-300', 'Gourmet Olive & Rosemary Pickle 300g', '["olive pickle","gourmet pickle","rosemary pickle","achaar"]', 'Gourmet', 'jar', 240, 195, 5, '2001', 2, 6, 180, NULL, 12, 3, datetime('now', '-38 days')),
  (21, 'MLK-AMUL-CURD', 'Amul Masti Dahi 400g', '["amul dahi","masti dahi","dahi","curd","amul curd"]', 'Dairy', 'cup', 40, 33, 0, '0403', 8, 16, 7, NULL, 12, 5, datetime('now', '-3 hours')),
  (22, 'GHE-AMUL-500', 'Amul Pure Ghee 500ml', '["amul ghee","pure ghee","ghee","desi ghee"]', 'Dairy', 'tin', 340, 305, 5, '0405', 4, 10, 270, NULL, 12, 5, datetime('now', '-1 day')),
  (23, 'COF-NESC-100', 'Nescafe Classic Coffee 100g', '["nescafe","coffee","nescafe coffee","instant coffee"]', 'Beverages', 'jar', 360, 312, 5, '0901', 4, 8, 365, NULL, 12, 5, datetime('now', '-18 hours')),
  (24, 'SNK-LAYS-50',  'Lay''s India''s Magic Masala 50g', '["lays","lays chips","magic masala","chips","blue lays"]', 'Snacks', 'pack', 20, 16.5, 5, '2005', 15, 40, 120, 10, 40, 3, datetime('now', '-2 hours')),
  (25, 'BIS-GOOD-200', 'Britannia Good Day Cashew 200g', '["good day","britannia good day","cashew biscuit","good day biscuit"]', 'Bakery', 'pack', 45, 38, 5, '1905', 8, 24, 180, 6, 24, 3, datetime('now', '-5 hours')),
  (26, 'CHC-CADB-130', 'Cadbury Dairy Milk Silk 130g', '["dairy milk","cadbury silk","silk chocolate","chocolate","cadbury"]', 'Confectionery', 'bar', 195, 166, 18, '1806', 5, 12, 240, NULL, 18, 3, datetime('now', '-9 hours')),
  (27, 'PER-DOVE-100', 'Dove Cream Beauty Bar 100g', '["dove","dove soap","beauty bar","sabun","soap"]', 'Personal Care', 'bar', 68, 57, 18, '3401', 8, 24, 730, 4, 24, 6, datetime('now', '-1 day')),
  (28, 'HOM-HARP-500', 'Harpic PowerPlus Disinfectant 500ml', '["harpic","toilet cleaner","disinfectant","harpic 500ml"]', 'Household', 'bottle', 108, 91, 18, '3402', 5, 12, 730, NULL, 12, 6, datetime('now', '-2 days')),
  (29, 'BEV-COKE-750', 'Coca-Cola Original 750ml', '["coca cola","coca-cola","coke","cola","coke 750ml"]', 'Beverages', 'bottle', 42, 34, 40, '2202', 12, 24, 150, NULL, 12, 4, datetime('now', '-4 hours')),
  (30, 'BEV-RDBL-250', 'Red Bull Energy Drink 250ml', '["red bull","redbull","energy drink","red bull can"]', 'Beverages', 'can', 125, 102, 40, '2202', 8, 24, 365, 4, 24, 4, datetime('now', '-6 hours'));

INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, received_at, expiry_date, source, notes) VALUES
  (1,  'AMUL-OLD-01', 8,   20,  25,   datetime('now', '-2 days'),  date('now', '+1 day'),   'seed', 'Expiring tomorrow — sell first (FEFO)'),
  (1,  'AMUL-NEW-02', 24,  24,  25,   datetime('now', '-3 hours'), date('now', '+6 days'),  'seed', 'Aaj wala fresh morning crate'),
  (2,  'MD-OLD-01',   4,   12,  62,   datetime('now', '-2 days'),  date('now', '+1 day'),   'seed', 'Expiring tomorrow — sell first (FEFO)'),
  (2,  'MD-NEW-02',   12,  12,  62,   datetime('now', '-3 hours'), date('now', '+5 days'),  'seed', 'Fresh morning delivery'),
  (3,  'BRIT-OLD-01', 6,   10,  42,   datetime('now', '-3 days'),  date('now', '+1 day'),   'seed', 'Expiring tomorrow — push at counter'),
  (3,  'BRIT-NEW-02', 10,  10,  42,   datetime('now', '-4 hours'), date('now', '+4 days'),  'seed', 'Fresh bakery drop'),
  (4,  'BTR-2026-A',  18,  24,  52,   datetime('now', '-10 days'), date('now', '+65 days'), 'seed', NULL),
  (5,  'EGG-2026-A',  48,  60,  5.5,  datetime('now', '-2 days'),  date('now', '+10 days'), 'seed', '2 crates'),
  (6,  'ATT-2026-A',  2,   10,  215,  datetime('now', '-15 days'), date('now', '+75 days'), 'seed', 'Low stock'),
  (7,  'OIL-2026-A',  3,   16,  120,  datetime('now', '-20 days'), date('now', '+150 days'),'seed', 'Low stock'),
  (8,  'SLT-2026-A',  22,  25,  24,   datetime('now', '-12 days'), date('now', '+320 days'),'seed', NULL),
  (9,  'RIC-2026-A',  18.5,25,  98,   datetime('now', '-8 days'),  date('now', '+170 days'),'seed', 'Loose sack'),
  (10, 'DAL-2026-A',  12,  20,  136,  datetime('now', '-10 days'), date('now', '+160 days'),'seed', 'Loose sack'),
  (11, 'SUG-2026-A',  4.5, 25,  40,   datetime('now', '-14 days'), date('now', '+340 days'),'seed', 'Low stock'),
  (12, 'MAG-2026-A',  6,   48,  12,   datetime('now', '-18 days'), date('now', '+210 days'),'seed', 'Low stock'),
  (13, 'PRL-2026-A',  32,  48,  8.5,  datetime('now', '-9 days'),  date('now', '+160 days'),'seed', NULL),
  (14, 'CLN-2026-A',  48,  64,  1.5,  datetime('now', '-20 days'), date('now', '+300 days'),'seed', '3 pattas (16 sachets/patta)'),
  (15, 'ENO-2026-A',  24,  30,  8,    datetime('now', '-15 days'), date('now', '+310 days'),'seed', '4 pattas (6 sachets/patta)'),
  (16, 'TEA-2026-A',  2,   12,  142,  datetime('now', '-22 days'), date('now', '+290 days'),'seed', 'Low stock'),
  (17, 'SRF-2026-A',  11,  15,  122,  datetime('now', '-14 days'), date('now', '+320 days'),'seed', NULL),
  (18, 'THM-2026-A',  16,  24,  34,   datetime('now', '-6 days'),  date('now', '+120 days'),'seed', '1+ peti in chiller'),
  (19, 'QUN-DEAD-01', 9,   10,  205,  datetime('now', '-65 days'), date('now', '+110 days'),'seed', 'Dead stock — 42 days idle'),
  (20, 'PCK-DEAD-01', 7,   8,   195,  datetime('now', '-60 days'), date('now', '+95 days'), 'seed', 'Dead stock — 38 days idle'),
  (21, 'CURD-OLD-01', 6,   12,  33,   datetime('now', '-3 days'),  date('now', '+2 days'),  'seed', 'Expiring in 2 days — sell first (FEFO)'),
  (21, 'CURD-NEW-02', 14,  16,  33,   datetime('now', '-3 hours'), date('now', '+7 days'),  'seed', 'Fresh cold-chain crate'),
  (22, 'GHE-2026-A',  10,  12,  305,  datetime('now', '-12 days'), date('now', '+190 days'),'seed', NULL),
  (23, 'COF-2026-A',  9,   12,  312,  datetime('now', '-10 days'), date('now', '+260 days'),'seed', NULL),
  (24, 'LAY-2026-A',  7,   40,  16.5, datetime('now', '-15 days'), date('now', '+70 days'), 'seed', 'Low stock'),
  (25, 'GDD-2026-A',  22,  24,  38,   datetime('now', '-7 days'),  date('now', '+135 days'),'seed', NULL),
  (26, 'SLK-2026-A',  14,  18,  166,  datetime('now', '-8 days'),  date('now', '+150 days'),'seed', NULL),
  (27, 'DOV-2026-A',  18,  24,  57,   datetime('now', '-14 days'), date('now', '+420 days'),'seed', NULL),
  (28, 'HRP-2026-A',  11,  12,  91,   datetime('now', '-16 days'), date('now', '+510 days'),'seed', NULL),
  (29, 'COK-2026-A',  20,  24,  34,   datetime('now', '-5 days'),  date('now', '+115 days'),'seed', 'Chilled beverage rack'),
  (30, 'RDB-2026-A',  4,   24,  102,  datetime('now', '-11 days'), date('now', '+240 days'),'seed', 'Low stock — chiller top shelf');

INSERT INTO khata_customers (id, name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at) VALUES
  (1,  'Sharma ji',                  '["sharma","sharma ji","ramesh sharma","sharmaji"]',                   '+919870011122', '+91', '9870011122', 'ramesh.sharma@mail.in',       'Flat 302, Shanti Niketan',          '',                485,  5000,  datetime('now', '-1 day')),
  (2,  'Sunita Aunty',               '["sunita","sunita aunty","sunita ji","verma ji"]',                    '+919870022233', '+91', '9870022233', 'sunita.lane4@mail.in',        'House 14, Lane 4',                  '',                210,  3000,  datetime('now', '-2 days')),
  (3,  'Patel Bhai',                 '["patel","patel bhai","kiran patel","patelji"]',                      '+919870033344', '+91', '9870033344', 'kiran.patel@mail.in',         'Near Auto Stand',                   '',                840,  5000,  datetime('now', '-6 hours')),
  (4,  'Mehta Family',               '["mehta","mehta ji","anil mehta","mehta family"]',                    '+919870044455', '+91', '9870044455', 'anil.mehta@mail.in',          'Block B, Tower 2',                  '',                120,  4000,  datetime('now', '-3 days')),
  (5,  'Raju Chaiwala',              '["raju","raju bhai","raju chaiwala","chaiwala"]',                     '+919870055566', '+91', '9870055566', 'raju.tea@mail.in',            'Corner Tea Stall',                  '',                650,  3500,  datetime('now', '-5 hours')),
  (6,  'Cafe BrewHaus Pune',         '["brewhaus","cafe brewhaus","brewhaus pune","cafe"]',                 '+919823110044', '+91', '9823110044', 'orders@brewhaus.in',          'Lane 7, Koregaon Park, Pune',       '27AABCB4512K1Z4', 1850, 15000, datetime('now', '-1 day')),
  (7,  'Deshmukh Catering Services', '["deshmukh","deshmukh catering","catering"]',                         '+919822449900', '+91', '9822449900', 'billing@deshmukhcatering.in', 'Plot 19, Shivajinagar, Pune',       '27AAECD8821M1Z8', 3400, 25000, datetime('now', '-2 days')),
  (8,  'Kulkarni Household',         '["kulkarni","kulkarni family","kulkarni household"]',                 '+919850123498', '+91', '9850123498', 'kulkarni.home@mail.in',       'Bungalow 8, Prabhat Road',          '',                320,  5000,  datetime('now', '-3 days')),
  (9,  'Zenith Co-Working Pantry',   '["zenith","zenith coworking","zenith pantry","pantry"]',              '+919765432188', '+91', '9765432188', 'ops@zenithspace.in',          'Floor 4, Baner Tech Park, Pune',    '27AADCZ9910P1Z2', 960,  20000, datetime('now', '-1 day')),
  (10, 'Verma Medical & General',    '["verma medical","verma pharmacy","verma general"]',                  '+919890665544', '+91', '9890665544', 'verma.med@mail.in',           'Shop 5, FC Road, Pune',             '27AABFV3319R1Z5', 0,    10000, datetime('now', '-4 days'));

INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone, created_at) VALUES
  ('sale_cash',     NULL, 301,  '1 Aashirvaad atta aur 2 Tata namak cash', 'Sold 1 bag Aashirvaad Atta + 2 pack Tata Salt (Cash)', '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":1,"unit":"bag","unit_price":245,"line_total":245},{"sku_id":8,"sku_name":"Tata Salt Iodised 1kg","qty":2,"unit":"pack","unit_price":28,"line_total":56}]', '[]', 0, date('now', '-13 days') || ' 10:15:00'),
  ('sale_upi',      NULL, 177,  '1 Fortune oil aur 3 Maggi UPI se', 'Sold 1 pouch Fortune Oil + 3 pack Maggi Noodles (via UPI)', '[{"sku_id":7,"sku_name":"Fortune Sunlite Refined Oil 1L","qty":1,"unit":"pouch","unit_price":135,"line_total":135},{"sku_id":12,"sku_name":"Maggi 2-Minute Masala Noodles 70g","qty":3,"unit":"pack","unit_price":14,"line_total":42}]', '[]', 0, date('now', '-13 days') || ' 18:20:00'),
  ('sale_khata',    6,    700,  'Cafe BrewHaus 10 Amul milk, 1 Nescafe, 1 Amul butter khata', 'Sold 10 pouch Amul Taaza Milk + 1 jar Nescafe Coffee + 1 pack Amul Butter to Cafe BrewHaus Pune (Khata)', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":10,"unit":"pouch","unit_price":28,"line_total":280},{"sku_id":23,"sku_name":"Nescafe Classic Coffee 100g","qty":1,"unit":"jar","unit_price":360,"line_total":360},{"sku_id":4,"sku_name":"Amul Pasteurised Butter 100g","qty":1,"unit":"pack","unit_price":60,"line_total":60}]', '[]', 0, date('now', '-12 days') || ' 09:40:00'),
  ('sale_cash',     NULL, 216,  '2 Dove soap aur 4 Lay''s magic masala cash', 'Sold 2 bar Dove Soap + 4 pack Lay''s Magic Masala (Cash)', '[{"sku_id":27,"sku_name":"Dove Cream Beauty Bar 100g","qty":2,"unit":"bar","unit_price":68,"line_total":136},{"sku_id":24,"sku_name":"Lay''s India''s Magic Masala 50g","qty":4,"unit":"pack","unit_price":20,"line_total":80}]', '[]', 0, date('now', '-12 days') || ' 17:05:00'),
  ('sale_upi',      8,    315,  'Kulkarni Household 2 kg Basmati Rice, 1 Good Day, 3 Parle-G card', 'Sold 2 kg India Gate Basmati Rice + 1 pack Britannia Good Day + 3 pack Parle-G to Kulkarni Household (via Card)', '[{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":2,"unit":"kg","unit_price":120,"line_total":240},{"sku_id":25,"sku_name":"Britannia Good Day Cashew 200g","qty":1,"unit":"pack","unit_price":45,"line_total":45},{"sku_id":13,"sku_name":"Parle-G Gold Biscuits 100g","qty":3,"unit":"pack","unit_price":10,"line_total":30}]', '[]', 0, date('now', '-11 days') || ' 11:10:00'),
  ('khata_payment', 2,    250,  'Sunita Aunty ne 250 rupay cash jama kiye', 'Received ₹250 Khata payment (via Cash) from Sunita Aunty (new balance ₹210)', '[]', '[]', 0, date('now', '-11 days') || ' 19:30:00'),
  ('sale_khata',    7,    1120, 'Deshmukh Catering 5 kg rice, 2 kg toor dal, 20 Parle-G khata', 'Sold 5 kg India Gate Basmati Rice + 2 kg Toor Dal + 20 pack Parle-G to Deshmukh Catering Services (Khata)', '[{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":5,"unit":"kg","unit_price":120,"line_total":600},{"sku_id":10,"sku_name":"Toor Dal Arhar (Loose)","qty":2,"unit":"kg","unit_price":160,"line_total":320},{"sku_id":13,"sku_name":"Parle-G Gold Biscuits 100g","qty":20,"unit":"pack","unit_price":10,"line_total":200}]', '[]', 0, date('now', '-10 days') || ' 08:50:00'),
  ('sale_cash',     NULL, 250,  '2 Red Bull cash', 'Sold 2 can Red Bull Energy Drink (Cash)', '[{"sku_id":30,"sku_name":"Red Bull Energy Drink 250ml","qty":2,"unit":"can","unit_price":125,"line_total":250}]', '[]', 0, date('now', '-10 days') || ' 16:45:00'),
  ('sale_upi',      NULL, 303,  '1 Cadbury Silk aur 1 Harpic UPI', 'Sold 1 bar Cadbury Dairy Milk Silk + 1 bottle Harpic PowerPlus (via UPI)', '[{"sku_id":26,"sku_name":"Cadbury Dairy Milk Silk 130g","qty":1,"unit":"bar","unit_price":195,"line_total":195},{"sku_id":28,"sku_name":"Harpic PowerPlus Disinfectant 500ml","qty":1,"unit":"bottle","unit_price":108,"line_total":108}]', '[]', 0, date('now', '-9 days') || ' 12:20:00'),
  ('sale_khata',    9,    495,  'Zenith Pantry 1 Nescafe aur 3 Good Day khata', 'Sold 1 jar Nescafe Coffee + 3 pack Britannia Good Day to Zenith Co-Working Pantry (Khata)', '[{"sku_id":23,"sku_name":"Nescafe Classic Coffee 100g","qty":1,"unit":"jar","unit_price":360,"line_total":360},{"sku_id":25,"sku_name":"Britannia Good Day Cashew 200g","qty":3,"unit":"pack","unit_price":45,"line_total":135}]', '[]', 0, date('now', '-9 days') || ' 20:10:00'),
  ('sale_cash',     NULL, 340,  '1 Amul pure ghee 500ml cash', 'Sold 1 tin Amul Pure Ghee 500ml (Cash)', '[{"sku_id":22,"sku_name":"Amul Pure Ghee 500ml","qty":1,"unit":"tin","unit_price":340,"line_total":340}]', '[]', 0, date('now', '-8 days') || ' 10:00:00'),
  ('khata_payment', 7,    1500, 'Deshmukh Catering 1500 bank transfer jama', 'Received ₹1500 Khata payment (via Bank Transfer) from Deshmukh Catering Services', '[]', '[]', 0, date('now', '-8 days') || ' 18:15:00'),
  ('sale_upi',      10,   452,  'Verma Medical 2 Harpic, 10 Eno sachet, 2 Dove soap bank transfer', 'Sold 2 bottle Harpic + 10 sachet Eno + 2 bar Dove Soap to Verma Medical & General (via Bank Transfer)', '[{"sku_id":28,"sku_name":"Harpic PowerPlus Disinfectant 500ml","qty":2,"unit":"bottle","unit_price":108,"line_total":216},{"sku_id":15,"sku_name":"Eno Lemon Fruit Salt Sachet","qty":10,"unit":"sachet","unit_price":10,"line_total":100},{"sku_id":27,"sku_name":"Dove Cream Beauty Bar 100g","qty":2,"unit":"bar","unit_price":68,"line_total":136}]', '[]', 0, date('now', '-7 days') || ' 09:30:00'),
  ('sale_cash',     NULL, 196,  '2 Amul dahi, 2 Amul milk, 1 Amul butter cash', 'Sold 2 cup Amul Masti Dahi + 2 pouch Amul Milk + 1 pack Amul Butter (Cash)', '[{"sku_id":21,"sku_name":"Amul Masti Dahi 400g","qty":2,"unit":"cup","unit_price":40,"line_total":80},{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":2,"unit":"pouch","unit_price":28,"line_total":56},{"sku_id":4,"sku_name":"Amul Pasteurised Butter 100g","qty":1,"unit":"pack","unit_price":60,"line_total":60}]', '[]', 0, date('now', '-7 days') || ' 17:40:00'),
  ('sale_khata',    3,    344,  'Patel Bhai 4 Thums Up, 3 Coca-Cola, 1 Britannia bread khata', 'Sold 4 bottle Thums Up + 3 bottle Coca-Cola + 1 loaf Britannia Bread to Patel Bhai (Khata)', '[{"sku_id":18,"sku_name":"Thums Up Cold Drink 750ml","qty":4,"unit":"bottle","unit_price":42,"line_total":168},{"sku_id":29,"sku_name":"Coca-Cola Original 750ml","qty":3,"unit":"bottle","unit_price":42,"line_total":126},{"sku_id":3,"sku_name":"Britannia Brown Bread 400g","qty":1,"unit":"loaf","unit_price":50,"line_total":50}]', '[]', 0, date('now', '-6 days') || ' 11:25:00'),
  ('sale_upi',      NULL, 271,  '1 Tata Tea Gold, 2 kg cheeni, 1 Maggi UPI', 'Sold 1 pack Tata Tea Gold + 2 kg Sugar + 1 pack Maggi (via UPI)', '[{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":1,"unit":"pack","unit_price":165,"line_total":165},{"sku_id":11,"sku_name":"Refined Sugar / Cheeni (Loose)","qty":2,"unit":"kg","unit_price":46,"line_total":92},{"sku_id":12,"sku_name":"Maggi 2-Minute Masala Noodles 70g","qty":1,"unit":"pack","unit_price":14,"line_total":14}]', '[]', 0, date('now', '-6 days') || ' 19:00:00'),
  ('sale_cash',     NULL, 238,  '1 Surf Excel aur 14 ande cash', 'Sold 1 pack Surf Excel Quick Wash + 14 pcs Farm Eggs (Cash)', '[{"sku_id":17,"sku_name":"Surf Excel Quick Wash 1kg","qty":1,"unit":"pack","unit_price":140,"line_total":140},{"sku_id":5,"sku_name":"Fresh Farm White Eggs","qty":14,"unit":"pcs","unit_price":7,"line_total":98}]', '[]', 0, date('now', '-5 days') || ' 10:50:00'),
  ('khata_payment', 6,    900,  'Cafe BrewHaus ne 900 UPI se jama kiye', 'Received ₹900 Khata payment (via UPI) from Cafe BrewHaus Pune', '[]', '[]', 0, date('now', '-5 days') || ' 16:35:00'),
  ('sale_upi',      10,   535,  'Verma Medical 1 Amul ghee aur 1 Cadbury Silk card', 'Sold 1 tin Amul Pure Ghee + 1 bar Cadbury Dairy Milk Silk to Verma Medical & General (via Card)', '[{"sku_id":22,"sku_name":"Amul Pure Ghee 500ml","qty":1,"unit":"tin","unit_price":340,"line_total":340},{"sku_id":26,"sku_name":"Cadbury Dairy Milk Silk 130g","qty":1,"unit":"bar","unit_price":195,"line_total":195}]', '[]', 0, date('now', '-4 days') || ' 09:15:00'),
  ('sale_khata',    8,    320,  'Kulkarni Household 1 kg toor dal, 1 kg rice, 1 Amul dahi khata', 'Sold 1 kg Toor Dal + 1 kg Basmati Rice + 1 cup Amul Masti Dahi to Kulkarni Household (Khata)', '[{"sku_id":10,"sku_name":"Toor Dal Arhar (Loose)","qty":1,"unit":"kg","unit_price":160,"line_total":160},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":1,"unit":"kg","unit_price":120,"line_total":120},{"sku_id":21,"sku_name":"Amul Masti Dahi 400g","qty":1,"unit":"cup","unit_price":40,"line_total":40}]', '[]', 0, date('now', '-4 days') || ' 18:45:00'),
  ('sale_cash',     NULL, 212,  '3 Coca-Cola, 2 Lay''s, 1 kg cheeni cash', 'Sold 3 bottle Coca-Cola + 2 pack Lay''s Magic Masala + 1 kg Sugar (Cash)', '[{"sku_id":29,"sku_name":"Coca-Cola Original 750ml","qty":3,"unit":"bottle","unit_price":42,"line_total":126},{"sku_id":24,"sku_name":"Lay''s India''s Magic Masala 50g","qty":2,"unit":"pack","unit_price":20,"line_total":40},{"sku_id":11,"sku_name":"Refined Sugar / Cheeni (Loose)","qty":1,"unit":"kg","unit_price":46,"line_total":46}]', '[]', 0, date('now', '-3 days') || ' 11:40:00'),
  ('sale_khata',    7,    878,  'Deshmukh Catering 2 atta, 2 Fortune oil, 1 MD milk, 1 bread khata', 'Sold 2 bag Aashirvaad Atta + 2 pouch Fortune Oil + 1 pouch Mother Dairy Milk + 1 loaf Bread to Deshmukh Catering Services (Khata)', '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":2,"unit":"bag","unit_price":245,"line_total":490},{"sku_id":7,"sku_name":"Fortune Sunlite Refined Oil 1L","qty":2,"unit":"pouch","unit_price":135,"line_total":270},{"sku_id":2,"sku_name":"Mother Dairy Full Cream Milk 1L","qty":1,"unit":"pouch","unit_price":68,"line_total":68},{"sku_id":3,"sku_name":"Britannia Brown Bread 400g","qty":1,"unit":"loaf","unit_price":50,"line_total":50}]', '[]', 0, date('now', '-3 days') || ' 17:20:00'),
  ('sale_upi',      5,    445,  'Raju Chaiwala 10 Amul milk aur 1 Tata Tea UPI', 'Sold 10 pouch Amul Taaza Milk + 1 pack Tata Tea Gold to Raju Chaiwala (via UPI)', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":10,"unit":"pouch","unit_price":28,"line_total":280},{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":1,"unit":"pack","unit_price":165,"line_total":165}]', '[]', 0, date('now', '-2 days') || ' 10:10:00'),
  ('khata_payment', 1,    300,  'Sharma ji ne 300 rupay UPI se jama kiye', 'Received ₹300 Khata payment (via UPI) from Sharma ji', '[]', '[]', 0, date('now', '-2 days') || ' 19:05:00'),
  ('sale_khata',    9,    465,  'Zenith Pantry 2 Red Bull, 1 Cadbury Silk, 1 Lay''s khata', 'Sold 2 can Red Bull + 1 bar Cadbury Dairy Milk Silk + 1 pack Lay''s to Zenith Co-Working Pantry (Khata)', '[{"sku_id":30,"sku_name":"Red Bull Energy Drink 250ml","qty":2,"unit":"can","unit_price":125,"line_total":250},{"sku_id":26,"sku_name":"Cadbury Dairy Milk Silk 130g","qty":1,"unit":"bar","unit_price":195,"line_total":195},{"sku_id":24,"sku_name":"Lay''s India''s Magic Masala 50g","qty":1,"unit":"pack","unit_price":20,"line_total":20}]', '[]', 0, date('now', '-1 day') || ' 09:50:00'),
  ('sale_upi',      NULL, 260,  '2 Harpic aur 22 Clinic Plus sachet UPI', 'Sold 2 bottle Harpic PowerPlus + 22 sachet Clinic Plus Shampoo (via UPI)', '[{"sku_id":28,"sku_name":"Harpic PowerPlus Disinfectant 500ml","qty":2,"unit":"bottle","unit_price":108,"line_total":216},{"sku_id":14,"sku_name":"Clinic Plus Shampoo Sachet 6ml","qty":22,"unit":"sachet","unit_price":2,"line_total":44}]', '[]', 0, date('now', '-1 day') || ' 18:10:00'),
  ('sale_khata',    1,    106,  'Sharma ji ko 2 Amul milk aur 1 Britannia bread khate mein', 'Sold 2 pouch Amul Taaza Milk + 1 loaf Britannia Bread to Sharma ji (Credit)', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":2,"unit":"pouch","unit_price":28,"line_total":56},{"sku_id":3,"sku_name":"Britannia Brown Bread 400g","qty":1,"unit":"loaf","unit_price":50,"line_total":50}]', '[]', 0, date('now') || ' 09:10:00'),
  ('sale_cash',     NULL, 84,   '1 darjan ande cash', 'Sold 12 pcs Fresh Farm White Eggs (Cash)', '[{"sku_id":5,"sku_name":"Fresh Farm White Eggs","qty":12,"unit":"pcs","unit_price":7,"line_total":84}]', '[]', 0, datetime('now', '-1 hour'));

INSERT INTO crm_deals (title, customer_id, customer_name, stage, expected_revenue, probability, priority, expected_close_date, notes) VALUES
  ('Shanti Niketan Monthly Grocery Subscription', 1, 'Sharma ji', 'proposal', 18500, 75, 'high', date('now', '+4 days'), 'Monthly recurring staples + dairy bundle for 4 flats'),
  ('Corner Stall Daily Milk & Tea Supply', 5, 'Raju Chaiwala', 'won', 12400, 100, 'high', date('now', '-1 day'), '6 crates Amul milk + 8 packs Tata Tea weekly'),
  ('Lane 4 Society Event Beverages & Snacks', 2, 'Sunita Aunty', 'qualified', 6800, 50, 'medium', date('now', '+7 days'), 'Cold drinks + Parle-G + Maggi bulk order'),
  ('Auto Stand Drivers Refreshment Pack', 3, 'Patel Bhai', 'new', 4200, 25, 'low', date('now', '+10 days'), 'Weekly beverages and biscuits'),
  ('Block B Corporate Pantry Monthly Refill', 4, 'Mehta Family', 'proposal', 15200, 70, 'high', date('now', '+3 days'), 'Tea, sugar, biscuits, and cleaning supplies'),
  ('Koregaon Park Cafe Dairy & Coffee Retainer', 6, 'Cafe BrewHaus Pune', 'won', 28000, 100, 'high', date('now', '-2 days'), 'Daily Amul milk, butter, curd & Nescafe supply'),
  ('Shivajinagar Wedding & Catering Bulk Grains', 7, 'Deshmukh Catering Services', 'proposal', 46500, 75, 'high', date('now', '+5 days'), 'Basmati rice, toor dal, pure ghee & oil crates'),
  ('Baner Tech Park Co-Working Pantry Contract', 9, 'Zenith Co-Working Pantry', 'qualified', 22000, 50, 'medium', date('now', '+6 days'), 'Weekly coffee, Red Bull, biscuits & snack trays');

INSERT INTO sales_orders (id, order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes, created_at) VALUES
  (1, 'SO-2026-001', 5,  'Raju Chaiwala',              'invoiced',  '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":20,"unit":"pouch","unit_price":28,"line_total":560},{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":4,"unit":"pack","unit_price":165,"line_total":660}]', 1220, 61, 1281, 'Weekly stall delivery', datetime('now', '-2 days')),
  (2, 'SO-2026-002', 1,  'Sharma ji',                  'confirmed', '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":2,"unit":"bag","unit_price":245,"line_total":490},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":5,"unit":"kg","unit_price":120,"line_total":600}]', 1090, 54.5, 1144.5, 'Deliver evening 6 PM', datetime('now', '-1 day')),
  (3, 'SO-2026-003', 4,  'Mehta Family',               'quotation', '[{"sku_id":7,"sku_name":"Fortune Sunlite Refined Oil 1L","qty":4,"unit":"pouch","unit_price":135,"line_total":540},{"sku_id":17,"sku_name":"Surf Excel Quick Wash 1kg","qty":3,"unit":"pack","unit_price":140,"line_total":420}]', 960, 48, 1008, 'Awaiting confirmation', datetime('now', '-5 hours')),
  (4, 'SO-2026-004', 6,  'Cafe BrewHaus Pune',         'invoiced',  '[{"sku_id":23,"sku_name":"Nescafe Classic Coffee 100g","qty":4,"unit":"jar","unit_price":360,"line_total":1440},{"sku_id":21,"sku_name":"Amul Masti Dahi 400g","qty":10,"unit":"cup","unit_price":40,"line_total":400}]', 1771.43, 68.57, 1840, 'Koregaon Park morning crate', datetime('now', '-5 days')),
  (5, 'SO-2026-005', 7,  'Deshmukh Catering Services', 'invoiced',  '[{"sku_id":22,"sku_name":"Amul Pure Ghee 500ml","qty":6,"unit":"tin","unit_price":340,"line_total":2040},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":10,"unit":"kg","unit_price":120,"line_total":1200}]', 3085.72, 154.28, 3240, 'Event prep dispatch', datetime('now', '-4 days')),
  (6, 'SO-2026-006', 9,  'Zenith Co-Working Pantry',   'confirmed', '[{"sku_id":30,"sku_name":"Red Bull Energy Drink 250ml","qty":6,"unit":"can","unit_price":125,"line_total":750},{"sku_id":25,"sku_name":"Britannia Good Day Cashew 200g","qty":8,"unit":"pack","unit_price":45,"line_total":360}]', 878.57, 231.43, 1110, 'Pantry chiller refill', datetime('now', '-3 days')),
  (7, 'SO-2026-007', 8,  'Kulkarni Household',         'quotation', '[{"sku_id":27,"sku_name":"Dove Cream Beauty Bar 100g","qty":4,"unit":"bar","unit_price":68,"line_total":272},{"sku_id":28,"sku_name":"Harpic PowerPlus Disinfectant 500ml","qty":2,"unit":"bottle","unit_price":108,"line_total":216}]', 413.56, 74.44, 488, 'Monthly home care basket', datetime('now', '-1 day')),
  (8, 'SO-2026-008', 10, 'Verma Medical & General',    'invoiced',  '[{"sku_id":15,"sku_name":"Eno Lemon Fruit Salt Sachet","qty":24,"unit":"sachet","unit_price":10,"line_total":240},{"sku_id":26,"sku_name":"Cadbury Dairy Milk Silk 130g","qty":4,"unit":"bar","unit_price":195,"line_total":780}]', 889.56, 130.44, 1020, 'Counter B2B invoice', datetime('now', '-6 days'));

INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date, paid_at, created_at) VALUES
  ('INV-2026-001', 1,    5,  'Raju Chaiwala',              'paid',    '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":20,"unit":"pouch","unit_price":28,"line_total":560},{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":4,"unit":"pack","unit_price":165,"line_total":660}]', 1220, 30.5, 30.5, 1281, 1281, date('now', '+5 days'), datetime('now', '-1 day'), datetime('now', '-2 days')),
  ('INV-2026-002', 2,    1,  'Sharma ji',                  'posted',  '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":2,"unit":"bag","unit_price":245,"line_total":490},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":5,"unit":"kg","unit_price":120,"line_total":600}]', 1090, 27.25, 27.25, 1144.5, 0, date('now', '+7 days'), NULL, datetime('now', '-1 day')),
  ('INV-2026-003', NULL, 3,  'Patel Bhai',                 'overdue', '[{"sku_id":18,"sku_name":"Thums Up Cold Drink 750ml","qty":12,"unit":"bottle","unit_price":42,"line_total":504},{"sku_id":13,"sku_name":"Parle-G Gold Biscuits 100g","qty":20,"unit":"pack","unit_price":10,"line_total":200}]', 704, 17.6, 17.6, 739.2, 0, date('now', '-3 days'), NULL, datetime('now', '-10 days')),
  ('INV-2026-004', 4,    6,  'Cafe BrewHaus Pune',         'paid',    '[{"sku_id":23,"sku_name":"Nescafe Classic Coffee 100g","qty":4,"unit":"jar","unit_price":360,"line_total":1440},{"sku_id":21,"sku_name":"Amul Masti Dahi 400g","qty":10,"unit":"cup","unit_price":40,"line_total":400}]', 1771.43, 34.29, 34.28, 1840, 1840, date('now', '+2 days'), datetime('now', '-4 days'), datetime('now', '-5 days')),
  ('INV-2026-005', 5,    7,  'Deshmukh Catering Services', 'posted',  '[{"sku_id":22,"sku_name":"Amul Pure Ghee 500ml","qty":6,"unit":"tin","unit_price":340,"line_total":2040},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":10,"unit":"kg","unit_price":120,"line_total":1200}]', 3085.72, 77.14, 77.14, 3240, 0, date('now', '+6 days'), NULL, datetime('now', '-4 days')),
  ('INV-2026-006', 6,    9,  'Zenith Co-Working Pantry',   'overdue', '[{"sku_id":30,"sku_name":"Red Bull Energy Drink 250ml","qty":6,"unit":"can","unit_price":125,"line_total":750},{"sku_id":25,"sku_name":"Britannia Good Day Cashew 200g","qty":8,"unit":"pack","unit_price":45,"line_total":360}]', 878.57, 115.72, 115.71, 1110, 0, date('now', '-2 days'), NULL, datetime('now', '-9 days')),
  ('INV-2026-007', 8,    10, 'Verma Medical & General',    'paid',    '[{"sku_id":15,"sku_name":"Eno Lemon Fruit Salt Sachet","qty":24,"unit":"sachet","unit_price":10,"line_total":240},{"sku_id":26,"sku_name":"Cadbury Dairy Milk Silk 130g","qty":4,"unit":"bar","unit_price":195,"line_total":780}]', 889.56, 65.22, 65.22, 1020, 1020, date('now', '+4 days'), datetime('now', '-5 days'), datetime('now', '-6 days')),
  ('INV-2026-008', NULL, 8,  'Kulkarni Household',         'posted',  '[{"sku_id":29,"sku_name":"Coca-Cola Original 750ml","qty":6,"unit":"bottle","unit_price":42,"line_total":252},{"sku_id":24,"sku_name":"Lay''s India''s Magic Masala 50g","qty":5,"unit":"pack","unit_price":20,"line_total":100}]', 275.24, 38.38, 38.38, 352, 0, date('now', '+5 days'), NULL, datetime('now', '-2 days'));

INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason, created_at) VALUES
  ('WH/IN/001',  'receipt',    1,  'Amul Taaza Toned Milk 500ml',           24,   'Mahavir Dairy',         'Cold Chiller A',   'Morning crate delivery', datetime('now', '-3 hours')),
  ('WH/IN/002',  'receipt',    3,  'Britannia Brown Bread 400g',            10,   'Mahavir Dairy',         'Bakery Rack B',    'Fresh bakery drop', datetime('now', '-4 hours')),
  ('WH/OUT/001', 'delivery',   5,  'Fresh Farm White Eggs',                 -12,  'Cold Chiller A',        'Customer Counter', 'Counter sale #2', datetime('now', '-3 hours')),
  ('WH/ADJ/001', 'adjustment', 11, 'Refined Sugar / Cheeni (Loose)',        -0.5, 'Grain Bins',            'Inventory Loss',   'Cycle count reconciliation', datetime('now', '-1 day')),
  ('WH/IN/003',  'receipt',    21, 'Amul Masti Dahi 400g',                  16,   'Sahyadri Cold Chain',   'Cold Chiller A',   'Fresh dairy crate', datetime('now', '-3 hours')),
  ('WH/IN/004',  'receipt',    22, 'Amul Pure Ghee 500ml',                  12,   'Sahyadri Cold Chain',   'Dairy Shelf B',    'Wholesale replenishment', datetime('now', '-12 days')),
  ('WH/IN/005',  'receipt',    23, 'Nescafe Classic Coffee 100g',           12,   'Sahyadri Cold Chain',   'Beverage Aisle',   'Weekly coffee restock', datetime('now', '-10 days')),
  ('WH/OUT/002', 'delivery',   27, 'Dove Cream Beauty Bar 100g',            -4,   'Personal Care Rack',    'Customer Counter', 'B2B counter pickup', datetime('now', '-7 days')),
  ('WH/OUT/003', 'delivery',   29, 'Coca-Cola Original 750ml',              -6,   'Beverage Cooler',       'Customer Counter', 'Chilled bottle sales', datetime('now', '-3 days')),
  ('WH/ADJ/002', 'adjustment', 30, 'Red Bull Energy Drink 250ml',           -2,   'Beverage Cooler',       'Sample Promo',     'Tasting counter promo', datetime('now', '-1 day'));

INSERT INTO cctv_cameras (id, name, location, stream_label, status) VALUES
  (1, 'Aisle cam', 'Snacks & dairy aisle', 'Demo replay · aisle', 'demo'),
  (2, 'Counter cam', 'Billing counter', 'Demo replay · counter', 'demo'),
  (3, 'Door cam', 'Shop entrance', 'Demo replay · door', 'demo');

INSERT INTO cctv_zones (id, camera_id, name, kind, sku_id, category, x, y, w, h) VALUES
  (1, 1, 'Biscuit shelf', 'shelf', 13, 'Snacks', 6, 14, 28, 34),
  (2, 1, 'Dairy chiller', 'shelf', 1, 'Dairy', 38, 12, 26, 38),
  (3, 1, 'Atta stack', 'shelf', 6, 'Staples', 68, 16, 26, 32),
  (4, 1, 'Maggi rack', 'shelf', 12, 'Snacks', 68, 54, 26, 28),
  (5, 2, 'Billing counter', 'counter', NULL, NULL, 18, 28, 64, 44),
  (6, 3, 'Exit door', 'door', NULL, NULL, 30, 22, 40, 56);

INSERT INTO cctv_events (camera_id, zone_id, track_label, event_type, dwell_seconds, sku_id, sku_name, created_at) VALUES
  (1, 1, 'Visitor A', 'dwell', 22, 13, 'Parle-G Gold Biscuits 100g', datetime('now', '-18 minutes')),
  (1, 2, 'Visitor B', 'dwell', 14, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-12 minutes')),
  (1, 2, 'Visitor B', 'pickup', 14, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-11 minutes')),
  (2, 5, 'Visitor B', 'counter', 8, 1, 'Amul Taaza Toned Milk 500ml', datetime('now', '-9 minutes')),
  (1, 3, 'Visitor C', 'dwell', 19, 6, 'Aashirvaad Shudh Chakki Atta 5kg', datetime('now', '-7 minutes')),
  (1, 4, 'Visitor D', 'dwell', 11, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-4 minutes')),
  (1, 4, 'Visitor D', 'pickup', 11, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-3 minutes')),
  (3, 6, 'Visitor D', 'exit', 0, 12, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-2 minutes'));

INSERT INTO cctv_alerts (camera_id, zone_id, track_label, sku_id, sku_name, status, reason, transaction_id, created_at) VALUES
  (3, 6, 'Visitor D', 12, 'Maggi 2-Minute Masala Noodles 70g', 'open', 'Picked Maggi from the rack and left through the door with no matching counter bill.', NULL, datetime('now', '-2 minutes'));

INSERT INTO employees (id, name, role) VALUES
  (1, 'Ramesh', 'Counter'),
  (2, 'Sunita', 'Billing'),
  (3, 'Imran', 'Stock');

INSERT INTO employee_logs (employee_id, action, created_at) VALUES
  (1, 'in', datetime('now', '-8 hours')),
  (1, 'out', datetime('now', '-3 hours')),
  (1, 'in', datetime('now', '-2 hours')),
  (2, 'in', datetime('now', '-7 hours')),
  (3, 'in', datetime('now', '-6 hours')),
  (3, 'out', datetime('now', '-40 minutes'));

INSERT INTO fridges (id, name, location, target_min, target_max, temperature_c, door_open, kind) VALUES
  (1, 'Dairy chiller', 'Aisle', 2, 6, 3.4, 0, 'chiller'),
  (2, 'Beverage cooler', 'Front', 2, 8, 9.6, 1, 'chiller'),
  (3, 'Deep freezer', 'Back store', -22, -14, -17.2, 0, 'deep_freezer');

INSERT INTO store_meta (key, value, updated_at)
VALUES ('store_state', 'seeded', datetime('now'))
ON CONFLICT(key) DO UPDATE SET value = 'seeded', updated_at = datetime('now');
`;