export const SCHEMA_SQL = `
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
  gst_rate REAL NOT NULL DEFAULT 5,
  hsn_code TEXT NOT NULL DEFAULT '',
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
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  gstin TEXT NOT NULL DEFAULT '',
  khata_balance REAL NOT NULL DEFAULT 0,
  credit_limit REAL NOT NULL DEFAULT 5000,
  last_transaction_at TEXT DEFAULT NULL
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
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_employee_logs_created ON employee_logs(created_at DESC);
`;

export const SEED_SQL = `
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
  (4, 'Metro Cold Drinks Depot', 'Imran Khan', '+919845990011', 'Beverages', 1);

INSERT INTO skus (
  id, sku_code, name, hinglish_aliases, category, base_unit,
  selling_price, cost_price, reorder_point, reorder_qty,
  default_shelf_life_days, units_per_patta, units_per_peti, supplier_id, last_sold_at
) VALUES
  (1,  'MLK-AMUL-500', 'Amul Taaza Toned Milk 500ml', '["amul milk","amul doodh","taaza doodh","doodh","milk","amul taaza","thaili doodh"]', 'Dairy', 'pouch', 28, 25, 12, 24, 3, NULL, 24, 1, datetime('now', '-2 hours')),
  (2,  'MLK-MD-1000',  'Mother Dairy Full Cream Milk 1L', '["mother dairy","full cream doodh","full cream milk","md milk","bada doodh"]', 'Dairy', 'pouch', 68, 62, 6, 12, 3, NULL, 12, 1, datetime('now', '-4 hours')),
  (3,  'BRD-BRIT-400', 'Britannia Brown Bread 400g', '["bread","brown bread","britannia bread","double roti"]', 'Bakery', 'loaf', 50, 42, 6, 12, 4, NULL, 10, 1, datetime('now', '-5 hours')),
  (4,  'BTR-AMUL-100', 'Amul Pasteurised Butter 100g', '["butter","amul butter","makkhan","amul makkhan"]', 'Dairy', 'pack', 60, 52, 6, 12, 90, NULL, 20, 1, datetime('now', '-1 day')),
  (5,  'EGG-FARM-001', 'Fresh Farm White Eggs', '["egg","eggs","anda","ande","anday"]', 'Dairy', 'pcs', 7, 5.5, 24, 60, 12, NULL, 30, 1, datetime('now', '-3 hours')),
  (6,  'ATT-AASH-5KG', 'Aashirvaad Shudh Chakki Atta 5kg', '["atta","aashirvaad atta","gehun atta","chakki atta","flour"]', 'Staples', 'bag', 245, 215, 5, 10, 90, NULL, 4, 2, datetime('now', '-6 hours')),
  (7,  'OIL-FORT-1L',  'Fortune Sunlite Refined Oil 1L', '["oil","tel","fortune oil","refined oil","sunlite oil","cooking oil"]', 'Staples', 'pouch', 135, 120, 8, 16, 180, NULL, 12, 2, datetime('now', '-3 hours')),
  (8,  'SLT-TATA-1KG', 'Tata Salt Iodised 1kg', '["namak","tata namak","salt","tata salt"]', 'Staples', 'pack', 28, 24, 8, 20, 365, NULL, 25, 2, datetime('now', '-1 day')),
  (9,  'RIC-IG-LOOSE', 'India Gate Basmati Rice (Loose)', '["chawal","basmati","basmati rice","rice","india gate chawal"]', 'Grains', 'kg', 120, 98, 8, 25, 180, NULL, 25, 2, datetime('now', '-4 hours')),
  (10, 'DAL-TOOR-LSE', 'Toor Dal Arhar (Loose)', '["toor dal","arhar dal","dal","daal","tuvar dal"]', 'Grains', 'kg', 160, 136, 6, 20, 180, NULL, 25, 2, datetime('now', '-7 hours')),
  (11, 'SUG-CHNI-LSE', 'Refined Sugar / Cheeni (Loose)', '["cheeni","chini","sugar","shakkar"]', 'Staples', 'kg', 46, 40, 10, 25, 365, NULL, 50, 2, datetime('now', '-2 hours')),
  (12, 'NOD-MAG-70G',  'Maggi 2-Minute Masala Noodles 70g', '["maggi","maggie","noodles","masala maggi"]', 'Snacks', 'pack', 14, 12, 15, 48, 270, 6, 24, 3, datetime('now', '-1 hour')),
  (13, 'BIS-PARL-100', 'Parle-G Gold Biscuits 100g', '["parle","parle g","parleg","biscuit","biskut"]', 'Snacks', 'pack', 10, 8.5, 12, 48, 180, 12, 24, 3, datetime('now', '-2 hours')),
  (14, 'SHM-CLNC-SCH', 'Clinic Plus Shampoo Sachet 6ml', '["clinic plus","shampoo","shampoo sachet","shampoo patta"]', 'Personal Care', 'sachet', 2, 1.5, 32, 64, 365, 16, 160, 3, datetime('now', '-1 day')),
  (15, 'ENO-LEMN-SCH', 'Eno Lemon Fruit Salt Sachet', '["eno","eno sachet","eno patta","fruit salt"]', 'OTC', 'sachet', 10, 8, 12, 30, 365, 6, 60, 3, datetime('now', '-2 days')),
  (16, 'TEA-TATA-250', 'Tata Tea Gold 250g', '["chai","chai patti","tata tea","tea","tata tea gold"]', 'Beverages', 'pack', 165, 142, 6, 12, 365, NULL, 20, 2, datetime('now', '-5 hours')),
  (17, 'DET-SURF-1KG', 'Surf Excel Quick Wash 1kg', '["surf","surf excel","detergent","washing powder","sarf"]', 'Household', 'pack', 140, 122, 5, 10, 365, NULL, 12, 3, datetime('now', '-1 day')),
  (18, 'BEV-THUM-750', 'Thums Up Cold Drink 750ml', '["thums up","thumbs up","cold drink","coke","thanda","bottle"]', 'Beverages', 'bottle', 42, 34, 12, 24, 150, NULL, 12, 4, datetime('now', '-3 hours')),
  (19, 'SPC-QUIN-500', 'Organic Quinoa Flakes 500g', '["quinoa","quinoa flakes","organic quinoa"]', 'Gourmet', 'pack', 250, 205, 2, 6, 240, NULL, 12, 3, datetime('now', '-42 days')),
  (20, 'SPC-PICK-300', 'Gourmet Olive & Rosemary Pickle 300g', '["olive pickle","gourmet pickle","rosemary pickle","achaar"]', 'Gourmet', 'jar', 240, 195, 2, 6, 180, NULL, 12, 3, datetime('now', '-38 days'));

INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, received_at, expiry_date, source, notes) VALUES
  (1, 'AMUL-OLD-01', 8,  20, 25, datetime('now', '-2 days'), date('now', '+1 day'),  'seed', 'Expiring tomorrow — sell first (FEFO)'),
  (1, 'AMUL-NEW-02', 24, 24, 25, datetime('now', '-3 hours'), date('now', '+6 days'), 'seed', 'Aaj wala fresh morning crate'),
  (2, 'MD-OLD-01',   4,  12, 62, datetime('now', '-2 days'), date('now', '+1 day'),  'seed', 'Expiring tomorrow — sell first (FEFO)'),
  (2, 'MD-NEW-02',   12, 12, 62, datetime('now', '-3 hours'), date('now', '+5 days'), 'seed', 'Fresh morning delivery'),
  (3, 'BRIT-OLD-01', 6,  10, 42, datetime('now', '-3 days'), date('now', '+1 day'),  'seed', 'Expiring tomorrow — push at counter'),
  (3, 'BRIT-NEW-02', 10, 10, 42, datetime('now', '-4 hours'), date('now', '+4 days'), 'seed', 'Fresh bakery drop'),
  (4, 'BTR-2026-A',  18, 24, 52, datetime('now', '-10 days'), date('now', '+65 days'), 'seed', NULL),
  (5, 'EGG-2026-A',  48, 60, 5.5, datetime('now', '-2 days'), date('now', '+10 days'), 'seed', '2 crates'),
  (6, 'ATT-2026-A',  2,  10, 215, datetime('now', '-15 days'), date('now', '+75 days'), 'seed', 'Low stock'),
  (7, 'OIL-2026-A',  3,  16, 120, datetime('now', '-20 days'), date('now', '+150 days'), 'seed', 'Low stock'),
  (8, 'SLT-2026-A',  22, 25, 24, datetime('now', '-12 days'), date('now', '+320 days'), 'seed', NULL),
  (9, 'RIC-2026-A',  18.5, 25, 98, datetime('now', '-8 days'), date('now', '+170 days'), 'seed', 'Loose sack'),
  (10, 'DAL-2026-A', 12, 20, 136, datetime('now', '-10 days'), date('now', '+160 days'), 'seed', 'Loose sack'),
  (11, 'SUG-2026-A', 4.5, 25, 40, datetime('now', '-14 days'), date('now', '+340 days'), 'seed', 'Low stock'),
  (12, 'MAG-2026-A', 6, 48, 12, datetime('now', '-18 days'), date('now', '+210 days'), 'seed', 'Low stock'),
  (13, 'PRL-2026-A', 32, 48, 8.5, datetime('now', '-9 days'), date('now', '+160 days'), 'seed', NULL),
  (14, 'CLN-2026-A', 48, 64, 1.5, datetime('now', '-20 days'), date('now', '+300 days'), 'seed', '3 pattas (16 sachets/patta)'),
  (15, 'ENO-2026-A', 24, 30, 8, datetime('now', '-15 days'), date('now', '+310 days'), 'seed', '4 pattas (6 sachets/patta)'),
  (16, 'TEA-2026-A', 2, 12, 142, datetime('now', '-22 days'), date('now', '+290 days'), 'seed', 'Low stock'),
  (17, 'SRF-2026-A', 11, 15, 122, datetime('now', '-14 days'), date('now', '+320 days'), 'seed', NULL),
  (18, 'THM-2026-A', 16, 24, 34, datetime('now', '-6 days'), date('now', '+120 days'), 'seed', '1+ peti in chiller'),
  (19, 'QUN-DEAD-01', 9, 10, 205, datetime('now', '-65 days'), date('now', '+110 days'), 'seed', 'Dead stock — 42 days idle'),
  (20, 'PCK-DEAD-01', 7, 8, 195, datetime('now', '-60 days'), date('now', '+95 days'), 'seed', 'Dead stock — 38 days idle');

INSERT INTO khata_customers (id, name, aliases, phone, address, khata_balance, credit_limit, last_transaction_at) VALUES
  (1, 'Sharma ji',    '["sharma","sharma ji","ramesh sharma","sharmaji"]', '+919870011122', 'Flat 302, Shanti Niketan', 485, 5000, datetime('now', '-1 day')),
  (2, 'Sunita Aunty', '["sunita","sunita aunty","sunita ji","verma ji"]',  '+919870022233', 'House 14, Lane 4',         210, 3000, datetime('now', '-2 days')),
  (3, 'Patel Bhai',   '["patel","patel bhai","kiran patel","patelji"]',    '+919870033344', 'Near Auto Stand',          840, 5000, datetime('now', '-6 hours')),
  (4, 'Mehta Family', '["mehta","mehta ji","anil mehta","mehta family"]',  '+919870044455', 'Block B, Tower 2',         120, 4000, datetime('now', '-3 days')),
  (5, 'Raju Chaiwala','["raju","raju bhai","raju chaiwala","chaiwala"]',   '+919870055566', 'Corner Tea Stall',         650, 3500, datetime('now', '-5 hours'));

INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone, created_at) VALUES
  ('sale_khata', 1, 146, 'Sharma ji ko 2 Amul milk aur 1 Britannia bread khate mein', 'Sold 2 pouch Amul Taaza Milk + 1 loaf Britannia Bread to Sharma ji (Credit)', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":2,"unit":"pouch","unit_price":28,"line_total":56},{"sku_id":3,"sku_name":"Britannia Brown Bread 400g","qty":1,"unit":"loaf","unit_price":50,"line_total":50}]', '[]', 0, datetime('now', '-6 hours')),
  ('sale_cash', NULL, 84, '1 darjan ande cash', 'Sold 12 pcs Fresh Farm White Eggs (Cash)', '[{"sku_id":5,"sku_name":"Fresh Farm White Eggs","qty":12,"unit":"pcs","unit_price":7,"line_total":84}]', '[]', 0, datetime('now', '-3 hours'));

INSERT INTO crm_deals (title, customer_id, customer_name, stage, expected_revenue, probability, priority, expected_close_date, notes) VALUES
  ('Shanti Niketan Monthly Grocery Subscription', 1, 'Sharma ji', 'proposal', 18500, 75, 'high', date('now', '+4 days'), 'Monthly recurring staples + dairy bundle for 4 flats'),
  ('Corner Stall Daily Milk & Tea Supply', 5, 'Raju Chaiwala', 'won', 12400, 100, 'high', date('now', '-1 day'), '6 crates Amul milk + 8 packs Tata Tea weekly'),
  ('Lane 4 Society Event Beverages & Snacks', 2, 'Sunita Aunty', 'qualified', 6800, 50, 'medium', date('now', '+7 days'), 'Cold drinks + Parle-G + Maggi bulk order'),
  ('Auto Stand Drivers Refreshment Pack', 3, 'Patel Bhai', 'new', 4200, 25, 'low', date('now', '+10 days'), 'Weekly beverages and biscuits'),
  ('Block B Corporate Pantry Monthly Refill', 4, 'Mehta Family', 'proposal', 15200, 70, 'high', date('now', '+3 days'), 'Tea, sugar, biscuits, and cleaning supplies');

INSERT INTO sales_orders (id, order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes, created_at) VALUES
  (1, 'SO-2026-001', 5, 'Raju Chaiwala', 'invoiced', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":20,"unit":"pouch","unit_price":28,"line_total":560},{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":4,"unit":"pack","unit_price":165,"line_total":660}]', 1220, 61, 1281, 'Weekly stall delivery', datetime('now', '-2 days')),
  (2, 'SO-2026-002', 1, 'Sharma ji', 'confirmed', '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":2,"unit":"bag","unit_price":245,"line_total":490},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":5,"unit":"kg","unit_price":120,"line_total":600}]', 1090, 54.5, 1144.5, 'Deliver evening 6 PM', datetime('now', '-1 day')),
  (3, 'SO-2026-003', 4, 'Mehta Family', 'quotation', '[{"sku_id":7,"sku_name":"Fortune Sunlite Refined Oil 1L","qty":4,"unit":"pouch","unit_price":135,"line_total":540},{"sku_id":17,"sku_name":"Surf Excel Quick Wash 1kg","qty":3,"unit":"pack","unit_price":140,"line_total":420}]', 960, 48, 1008, 'Awaiting confirmation', datetime('now', '-5 hours'));

INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date, paid_at, created_at) VALUES
  ('INV-2026-001', 1, 5, 'Raju Chaiwala', 'paid', '[{"sku_id":1,"sku_name":"Amul Taaza Toned Milk 500ml","qty":20,"unit":"pouch","unit_price":28,"line_total":560},{"sku_id":16,"sku_name":"Tata Tea Gold 250g","qty":4,"unit":"pack","unit_price":165,"line_total":660}]', 1220, 30.5, 30.5, 1281, 1281, date('now', '+5 days'), datetime('now', '-1 day'), datetime('now', '-2 days')),
  ('INV-2026-002', 2, 1, 'Sharma ji', 'posted', '[{"sku_id":6,"sku_name":"Aashirvaad Shudh Chakki Atta 5kg","qty":2,"unit":"bag","unit_price":245,"line_total":490},{"sku_id":9,"sku_name":"India Gate Basmati Rice (Loose)","qty":5,"unit":"kg","unit_price":120,"line_total":600}]', 1090, 27.25, 27.25, 1144.5, 0, date('now', '+7 days'), NULL, datetime('now', '-1 day')),
  ('INV-2026-003', NULL, 3, 'Patel Bhai', 'overdue', '[{"sku_id":18,"sku_name":"Thums Up Cold Drink 750ml","qty":12,"unit":"bottle","unit_price":42,"line_total":504},{"sku_id":13,"sku_name":"Parle-G Gold Biscuits 100g","qty":20,"unit":"pack","unit_price":10,"line_total":200}]', 704, 17.6, 17.6, 739.2, 0, date('now', '-3 days'), NULL, datetime('now', '-10 days'));

INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason, created_at) VALUES
  ('WH/IN/001', 'receipt', 1, 'Amul Taaza Toned Milk 500ml', 24, 'Mahavir Dairy', 'Cold Chiller A', 'Morning crate delivery', datetime('now', '-3 hours')),
  ('WH/IN/002', 'receipt', 3, 'Britannia Brown Bread 400g', 10, 'Mahavir Dairy', 'Bakery Rack B', 'Fresh bakery drop', datetime('now', '-4 hours')),
  ('WH/OUT/001', 'delivery', 5, 'Fresh Farm White Eggs', -12, 'Cold Chiller A', 'Customer Counter', 'Counter sale #2', datetime('now', '-3 hours')),
  ('WH/ADJ/001', 'adjustment', 11, 'Refined Sugar / Cheeni (Loose)', -0.5, 'Grain Bins', 'Inventory Loss', 'Cycle count reconciliation', datetime('now', '-1 day'));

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

INSERT INTO fridges (id, name, location, target_min, target_max, temperature_c, door_open) VALUES
  (1, 'Dairy chiller', 'Aisle', 2, 6, 3.4, 0),
  (2, 'Beverage cooler', 'Front', 2, 8, 9.6, 1),
  (3, 'Deep freezer', 'Back store', -22, -14, -17.2, 0);
`;
