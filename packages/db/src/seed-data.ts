import type { DbAdapter, TopUpDemoResult } from './types.js';

export const WIPE_TABLES_SQL = `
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
`;

function sqlStr(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlNum(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  return Number.isFinite(value) ? String(value) : 'NULL';
}

interface SqlExpr {
  expr: string;
}

const sqlExpr = (expr: string): SqlExpr => ({ expr });

function sqlVal(v: string | number | null | undefined | SqlExpr): string {
  if (v !== null && typeof v === 'object' && 'expr' in v) return v.expr;
  if (typeof v === 'number') return sqlNum(v);
  return sqlStr(v);
}

interface SeedSupplier {
  id: number;
  name: string;
  contact_name: string;
  whatsapp_phone: string;
  category: string;
  lead_time_days: number;
}

interface SeedSku {
  id: number;
  sku_code: string;
  name: string;
  hinglish_aliases: string;
  category: string;
  base_unit: string;
  selling_price: number;
  cost_price: number;
  gst_rate: number;
  hsn_code: string;
  reorder_point: number;
  reorder_qty: number;
  default_shelf_life_days: number;
  units_per_patta: number | null;
  units_per_peti: number | null;
  supplier_id: number;
  last_sold_at: SqlExpr;
}

interface SeedBatch {
  sku_id: number;
  batch_code: string;
  qty_remaining: number;
  qty_initial: number;
  cost_price: number;
  received_at: SqlExpr;
  expiry_date: SqlExpr;
  source: string;
  notes: string | null;
}

interface SeedCustomer {
  id: number;
  name: string;
  aliases: string;
  phone: string;
  phone_country_code: string;
  phone_number: string;
  email: string;
  address: string;
  gstin: string;
  khata_balance: number;
  credit_limit: number;
  last_transaction_at: SqlExpr;
}

interface SeedTxItem {
  sku_id: number;
  sku_name: string;
  qty: number;
  unit: string;
  unit_price: number;
  line_total: number;
}

interface SeedTx {
  tx_type: string;
  customer_id: number | null;
  total_amount: number;
  transcript: string;
  summary: string;
  items: SeedTxItem[];
  created_at: SqlExpr;
}

interface SeedDeal {
  title: string;
  customer_id: number | null;
  customer_name: string;
  stage: string;
  expected_revenue: number;
  probability: number;
  priority: string;
  expected_close_date: SqlExpr;
  notes: string;
}

interface SeedSalesOrder {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string;
  status: string;
  items: SeedTxItem[];
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  notes: string;
  created_at: SqlExpr;
}

interface SeedInvoice {
  invoice_number: string;
  sales_order_id: number | null;
  customer_id: number | null;
  customer_name: string;
  status: string;
  items: SeedTxItem[];
  subtotal: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  amount_paid: number;
  due_date: SqlExpr;
  paid_at: SqlExpr | null;
  created_at: SqlExpr;
}

interface SeedStockMove {
  reference: string;
  move_type: string;
  sku_id: number;
  sku_name: string;
  qty_delta: number;
  location_from: string;
  location_to: string;
  reason: string;
  created_at: SqlExpr;
}

const SEED_SUPPLIERS: SeedSupplier[] = [
  { id: 1, name: 'Mahavir Dairy & Bakery Distributors', contact_name: 'Rajesh Agarwal', whatsapp_phone: '+919820112233', category: 'Dairy & Bakery', lead_time_days: 1 },
  { id: 2, name: 'Shree Ganesh Kirana & Staples Wholesale', contact_name: 'Suresh Bansal', whatsapp_phone: '+919811445566', category: 'Staples & Grains', lead_time_days: 1 },
  { id: 3, name: 'Balaji FMCG Agencies', contact_name: 'Vikram Mehta', whatsapp_phone: '+919833778899', category: 'FMCG & Packaged', lead_time_days: 2 },
  { id: 4, name: 'Metro Cold Drinks Depot', contact_name: 'Imran Khan', whatsapp_phone: '+919845990011', category: 'Beverages', lead_time_days: 1 },
  { id: 5, name: 'Sahyadri Fresh Organic & Cold Chain', contact_name: 'Prakash Joshi', whatsapp_phone: '+919822556677', category: 'Dairy & Gourmet', lead_time_days: 1 },
  { id: 6, name: 'Deccan Personal & Home Care Wholesale', contact_name: 'Neha Kulkarni', whatsapp_phone: '+919860334455', category: 'Personal & Home Care', lead_time_days: 2 },
];

const SEED_SKUS: SeedSku[] = [
  { id: 1, sku_code: 'MLK-AMUL-500', name: 'Amul Taaza Toned Milk 500ml', hinglish_aliases: '["amul milk","amul doodh","taaza doodh","doodh","milk","amul taaza","thaili doodh"]', category: 'Dairy', base_unit: 'pouch', selling_price: 28, cost_price: 25, gst_rate: 0, hsn_code: '0401', reorder_point: 12, reorder_qty: 24, default_shelf_life_days: 3, units_per_patta: null, units_per_peti: 24, supplier_id: 1, last_sold_at: sqlExpr("datetime('now', '-2 hours')") },
  { id: 2, sku_code: 'MLK-MD-1000', name: 'Mother Dairy Full Cream Milk 1L', hinglish_aliases: '["mother dairy","full cream doodh","full cream milk","md milk","bada doodh"]', category: 'Dairy', base_unit: 'pouch', selling_price: 68, cost_price: 62, gst_rate: 0, hsn_code: '0401', reorder_point: 6, reorder_qty: 12, default_shelf_life_days: 3, units_per_patta: null, units_per_peti: 12, supplier_id: 1, last_sold_at: sqlExpr("datetime('now', '-4 hours')") },
  { id: 3, sku_code: 'BRD-BRIT-400', name: 'Britannia Brown Bread 400g', hinglish_aliases: '["bread","brown bread","britannia bread","double roti"]', category: 'Bakery', base_unit: 'loaf', selling_price: 50, cost_price: 42, gst_rate: 0, hsn_code: '1905', reorder_point: 6, reorder_qty: 12, default_shelf_life_days: 4, units_per_patta: null, units_per_peti: 10, supplier_id: 1, last_sold_at: sqlExpr("datetime('now', '-5 hours')") },
  { id: 4, sku_code: 'BTR-AMUL-100', name: 'Amul Pasteurised Butter 100g', hinglish_aliases: '["butter","amul butter","makkhan","amul makkhan"]', category: 'Dairy', base_unit: 'pack', selling_price: 60, cost_price: 52, gst_rate: 5, hsn_code: '0405', reorder_point: 6, reorder_qty: 12, default_shelf_life_days: 90, units_per_patta: null, units_per_peti: 20, supplier_id: 1, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 5, sku_code: 'EGG-FARM-001', name: 'Fresh Farm White Eggs', hinglish_aliases: '["egg","eggs","anda","ande","anday"]', category: 'Dairy', base_unit: 'pcs', selling_price: 7, cost_price: 5.5, gst_rate: 0, hsn_code: '0407', reorder_point: 24, reorder_qty: 60, default_shelf_life_days: 12, units_per_patta: null, units_per_peti: 30, supplier_id: 1, last_sold_at: sqlExpr("datetime('now', '-3 hours')") },
  { id: 6, sku_code: 'ATT-AASH-5KG', name: 'Aashirvaad Shudh Chakki Atta 5kg', hinglish_aliases: '["atta","aashirvaad atta","gehun atta","chakki atta","flour"]', category: 'Staples', base_unit: 'bag', selling_price: 245, cost_price: 215, gst_rate: 5, hsn_code: '1101', reorder_point: 5, reorder_qty: 10, default_shelf_life_days: 90, units_per_patta: null, units_per_peti: 4, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-6 hours')") },
  { id: 7, sku_code: 'OIL-FORT-1L', name: 'Fortune Sunlite Refined Oil 1L', hinglish_aliases: '["oil","tel","fortune oil","refined oil","sunlite oil","cooking oil"]', category: 'Staples', base_unit: 'pouch', selling_price: 135, cost_price: 120, gst_rate: 5, hsn_code: '1512', reorder_point: 8, reorder_qty: 16, default_shelf_life_days: 180, units_per_patta: null, units_per_peti: 12, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-3 hours')") },
  { id: 8, sku_code: 'SLT-TATA-1KG', name: 'Tata Salt Iodised 1kg', hinglish_aliases: '["namak","tata namak","salt","tata salt"]', category: 'Staples', base_unit: 'pack', selling_price: 28, cost_price: 24, gst_rate: 0, hsn_code: '2501', reorder_point: 8, reorder_qty: 20, default_shelf_life_days: 365, units_per_patta: null, units_per_peti: 25, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 9, sku_code: 'RIC-IG-LOOSE', name: 'India Gate Basmati Rice (Loose)', hinglish_aliases: '["chawal","basmati","basmati rice","rice","india gate chawal"]', category: 'Grains', base_unit: 'kg', selling_price: 120, cost_price: 98, gst_rate: 5, hsn_code: '1006', reorder_point: 8, reorder_qty: 25, default_shelf_life_days: 180, units_per_patta: null, units_per_peti: 25, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-4 hours')") },
  { id: 10, sku_code: 'DAL-TOOR-LSE', name: 'Toor Dal Arhar (Loose)', hinglish_aliases: '["toor dal","arhar dal","dal","daal","tuvar dal"]', category: 'Grains', base_unit: 'kg', selling_price: 160, cost_price: 136, gst_rate: 5, hsn_code: '0713', reorder_point: 6, reorder_qty: 20, default_shelf_life_days: 180, units_per_patta: null, units_per_peti: 25, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-7 hours')") },
  { id: 11, sku_code: 'SUG-CHNI-LSE', name: 'Refined Sugar / Cheeni (Loose)', hinglish_aliases: '["cheeni","chini","sugar","shakkar"]', category: 'Staples', base_unit: 'kg', selling_price: 46, cost_price: 40, gst_rate: 5, hsn_code: '1701', reorder_point: 10, reorder_qty: 25, default_shelf_life_days: 365, units_per_patta: null, units_per_peti: 50, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-2 hours')") },
  { id: 12, sku_code: 'NOD-MAG-70G', name: 'Maggi 2-Minute Masala Noodles 70g', hinglish_aliases: '["maggi","maggie","noodles","masala maggi"]', category: 'Snacks', base_unit: 'pack', selling_price: 14, cost_price: 12, gst_rate: 5, hsn_code: '1902', reorder_point: 15, reorder_qty: 48, default_shelf_life_days: 270, units_per_patta: 6, units_per_peti: 24, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-1 hour')") },
  { id: 13, sku_code: 'BIS-PARL-100', name: 'Parle-G Gold Biscuits 100g', hinglish_aliases: '["parle","parle g","parleg","biscuit","biskut"]', category: 'Snacks', base_unit: 'pack', selling_price: 10, cost_price: 8.5, gst_rate: 5, hsn_code: '1905', reorder_point: 12, reorder_qty: 48, default_shelf_life_days: 180, units_per_patta: 12, units_per_peti: 24, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-2 hours')") },
  { id: 14, sku_code: 'SHM-CLNC-SCH', name: 'Clinic Plus Shampoo Sachet 6ml', hinglish_aliases: '["clinic plus","shampoo","shampoo sachet","shampoo patta"]', category: 'Personal Care', base_unit: 'sachet', selling_price: 2, cost_price: 1.5, gst_rate: 5, hsn_code: '3305', reorder_point: 32, reorder_qty: 64, default_shelf_life_days: 365, units_per_patta: 16, units_per_peti: 160, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 15, sku_code: 'ENO-LEMN-SCH', name: 'Eno Lemon Fruit Salt Sachet', hinglish_aliases: '["eno","eno sachet","eno patta","fruit salt"]', category: 'OTC', base_unit: 'sachet', selling_price: 10, cost_price: 8, gst_rate: 5, hsn_code: '3004', reorder_point: 12, reorder_qty: 30, default_shelf_life_days: 365, units_per_patta: 6, units_per_peti: 60, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-2 days')") },
  { id: 16, sku_code: 'TEA-TATA-250', name: 'Tata Tea Gold 250g', hinglish_aliases: '["chai","chai patti","tata tea","tea","tata tea gold"]', category: 'Beverages', base_unit: 'pack', selling_price: 165, cost_price: 142, gst_rate: 5, hsn_code: '0902', reorder_point: 6, reorder_qty: 12, default_shelf_life_days: 365, units_per_patta: null, units_per_peti: 20, supplier_id: 2, last_sold_at: sqlExpr("datetime('now', '-5 hours')") },
  { id: 17, sku_code: 'DET-SURF-1KG', name: 'Surf Excel Quick Wash 1kg', hinglish_aliases: '["surf","surf excel","detergent","washing powder","sarf"]', category: 'Household', base_unit: 'pack', selling_price: 140, cost_price: 122, gst_rate: 18, hsn_code: '3402', reorder_point: 5, reorder_qty: 10, default_shelf_life_days: 365, units_per_patta: null, units_per_peti: 12, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 18, sku_code: 'BEV-THUM-750', name: 'Thums Up Cold Drink 750ml', hinglish_aliases: '["thums up","thumbs up","cold drink","thanda","bottle"]', category: 'Beverages', base_unit: 'bottle', selling_price: 42, cost_price: 34, gst_rate: 40, hsn_code: '2202', reorder_point: 12, reorder_qty: 24, default_shelf_life_days: 150, units_per_patta: null, units_per_peti: 12, supplier_id: 4, last_sold_at: sqlExpr("datetime('now', '-3 hours')") },
  { id: 19, sku_code: 'SPC-QUIN-500', name: 'Organic Quinoa Flakes 500g', hinglish_aliases: '["quinoa","quinoa flakes","organic quinoa"]', category: 'Gourmet', base_unit: 'pack', selling_price: 250, cost_price: 205, gst_rate: 5, hsn_code: '1104', reorder_point: 2, reorder_qty: 6, default_shelf_life_days: 240, units_per_patta: null, units_per_peti: 12, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-42 days')") },
  { id: 20, sku_code: 'SPC-PICK-300', name: 'Gourmet Olive & Rosemary Pickle 300g', hinglish_aliases: '["olive pickle","gourmet pickle","rosemary pickle","achaar"]', category: 'Gourmet', base_unit: 'jar', selling_price: 240, cost_price: 195, gst_rate: 5, hsn_code: '2001', reorder_point: 2, reorder_qty: 6, default_shelf_life_days: 180, units_per_patta: null, units_per_peti: 12, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-38 days')") },
  { id: 21, sku_code: 'MLK-AMUL-CURD', name: 'Amul Masti Dahi 400g', hinglish_aliases: '["amul dahi","masti dahi","dahi","curd","amul curd"]', category: 'Dairy', base_unit: 'cup', selling_price: 40, cost_price: 33, gst_rate: 0, hsn_code: '0403', reorder_point: 8, reorder_qty: 16, default_shelf_life_days: 7, units_per_patta: null, units_per_peti: 12, supplier_id: 5, last_sold_at: sqlExpr("datetime('now', '-3 hours')") },
  { id: 22, sku_code: 'GHE-AMUL-500', name: 'Amul Pure Ghee 500ml', hinglish_aliases: '["amul ghee","pure ghee","ghee","desi ghee"]', category: 'Dairy', base_unit: 'tin', selling_price: 340, cost_price: 305, gst_rate: 5, hsn_code: '0405', reorder_point: 4, reorder_qty: 10, default_shelf_life_days: 270, units_per_patta: null, units_per_peti: 12, supplier_id: 5, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 23, sku_code: 'COF-NESC-100', name: 'Nescafe Classic Coffee 100g', hinglish_aliases: '["nescafe","coffee","nescafe coffee","instant coffee"]', category: 'Beverages', base_unit: 'jar', selling_price: 360, cost_price: 312, gst_rate: 5, hsn_code: '0901', reorder_point: 4, reorder_qty: 8, default_shelf_life_days: 365, units_per_patta: null, units_per_peti: 12, supplier_id: 5, last_sold_at: sqlExpr("datetime('now', '-18 hours')") },
  { id: 24, sku_code: 'SNK-LAYS-50', name: "Lay's India's Magic Masala 50g", hinglish_aliases: '["lays","lays chips","magic masala","chips","blue lays"]', category: 'Snacks', base_unit: 'pack', selling_price: 20, cost_price: 16.5, gst_rate: 5, hsn_code: '2005', reorder_point: 15, reorder_qty: 40, default_shelf_life_days: 120, units_per_patta: 10, units_per_peti: 40, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-2 hours')") },
  { id: 25, sku_code: 'BIS-GOOD-200', name: 'Britannia Good Day Cashew 200g', hinglish_aliases: '["good day","britannia good day","cashew biscuit","good day biscuit"]', category: 'Bakery', base_unit: 'pack', selling_price: 45, cost_price: 38, gst_rate: 5, hsn_code: '1905', reorder_point: 8, reorder_qty: 24, default_shelf_life_days: 180, units_per_patta: 6, units_per_peti: 24, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-5 hours')") },
  { id: 26, sku_code: 'CHC-CADB-130', name: 'Cadbury Dairy Milk Silk 130g', hinglish_aliases: '["dairy milk","cadbury silk","silk chocolate","chocolate","cadbury"]', category: 'Confectionery', base_unit: 'bar', selling_price: 195, cost_price: 166, gst_rate: 18, hsn_code: '1806', reorder_point: 5, reorder_qty: 12, default_shelf_life_days: 240, units_per_patta: null, units_per_peti: 18, supplier_id: 3, last_sold_at: sqlExpr("datetime('now', '-9 hours')") },
  { id: 27, sku_code: 'PER-DOVE-100', name: 'Dove Cream Beauty Bar 100g', hinglish_aliases: '["dove","dove soap","beauty bar","sabun","soap"]', category: 'Personal Care', base_unit: 'bar', selling_price: 68, cost_price: 57, gst_rate: 18, hsn_code: '3401', reorder_point: 8, reorder_qty: 24, default_shelf_life_days: 730, units_per_patta: 4, units_per_peti: 24, supplier_id: 6, last_sold_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 28, sku_code: 'HOM-HARP-500', name: 'Harpic PowerPlus Disinfectant 500ml', hinglish_aliases: '["harpic","toilet cleaner","disinfectant","harpic 500ml"]', category: 'Household', base_unit: 'bottle', selling_price: 108, cost_price: 91, gst_rate: 18, hsn_code: '3402', reorder_point: 5, reorder_qty: 12, default_shelf_life_days: 730, units_per_patta: null, units_per_peti: 12, supplier_id: 6, last_sold_at: sqlExpr("datetime('now', '-2 days')") },
  { id: 29, sku_code: 'BEV-COKE-750', name: 'Coca-Cola Original 750ml', hinglish_aliases: '["coca cola","coca-cola","coke","cola","coke 750ml"]', category: 'Beverages', base_unit: 'bottle', selling_price: 42, cost_price: 34, gst_rate: 40, hsn_code: '2202', reorder_point: 12, reorder_qty: 24, default_shelf_life_days: 150, units_per_patta: null, units_per_peti: 12, supplier_id: 4, last_sold_at: sqlExpr("datetime('now', '-4 hours')") },
  { id: 30, sku_code: 'BEV-RDBL-250', name: 'Red Bull Energy Drink 250ml', hinglish_aliases: '["red bull","redbull","energy drink","red bull can"]', category: 'Beverages', base_unit: 'can', selling_price: 125, cost_price: 102, gst_rate: 40, hsn_code: '2202', reorder_point: 8, reorder_qty: 24, default_shelf_life_days: 365, units_per_patta: 4, units_per_peti: 24, supplier_id: 4, last_sold_at: sqlExpr("datetime('now', '-6 hours')") },
];

const SEED_BATCHES: SeedBatch[] = [
  { sku_id: 1, batch_code: 'AMUL-OLD-01', qty_remaining: 8, qty_initial: 20, cost_price: 25, received_at: sqlExpr("datetime('now', '-2 days')"), expiry_date: sqlExpr("date('now', '+1 day')"), source: 'seed', notes: 'Expiring tomorrow — sell first (FEFO)' },
  { sku_id: 1, batch_code: 'AMUL-NEW-02', qty_remaining: 24, qty_initial: 24, cost_price: 25, received_at: sqlExpr("datetime('now', '-3 hours')"), expiry_date: sqlExpr("date('now', '+6 days')"), source: 'seed', notes: 'Aaj wala fresh morning crate' },
  { sku_id: 2, batch_code: 'MD-OLD-01', qty_remaining: 4, qty_initial: 12, cost_price: 62, received_at: sqlExpr("datetime('now', '-2 days')"), expiry_date: sqlExpr("date('now', '+1 day')"), source: 'seed', notes: 'Expiring tomorrow — sell first (FEFO)' },
  { sku_id: 2, batch_code: 'MD-NEW-02', qty_remaining: 12, qty_initial: 12, cost_price: 62, received_at: sqlExpr("datetime('now', '-3 hours')"), expiry_date: sqlExpr("date('now', '+5 days')"), source: 'seed', notes: 'Fresh morning delivery' },
  { sku_id: 3, batch_code: 'BRIT-OLD-01', qty_remaining: 6, qty_initial: 10, cost_price: 42, received_at: sqlExpr("datetime('now', '-3 days')"), expiry_date: sqlExpr("date('now', '+1 day')"), source: 'seed', notes: 'Expiring tomorrow — push at counter' },
  { sku_id: 3, batch_code: 'BRIT-NEW-02', qty_remaining: 10, qty_initial: 10, cost_price: 42, received_at: sqlExpr("datetime('now', '-4 hours')"), expiry_date: sqlExpr("date('now', '+4 days')"), source: 'seed', notes: 'Fresh bakery drop' },
  { sku_id: 4, batch_code: 'BTR-2026-A', qty_remaining: 18, qty_initial: 24, cost_price: 52, received_at: sqlExpr("datetime('now', '-10 days')"), expiry_date: sqlExpr("date('now', '+65 days')"), source: 'seed', notes: null },
  { sku_id: 5, batch_code: 'EGG-2026-A', qty_remaining: 48, qty_initial: 60, cost_price: 5.5, received_at: sqlExpr("datetime('now', '-2 days')"), expiry_date: sqlExpr("date('now', '+10 days')"), source: 'seed', notes: '2 crates' },
  { sku_id: 6, batch_code: 'ATT-2026-A', qty_remaining: 2, qty_initial: 10, cost_price: 215, received_at: sqlExpr("datetime('now', '-15 days')"), expiry_date: sqlExpr("date('now', '+75 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 7, batch_code: 'OIL-2026-A', qty_remaining: 3, qty_initial: 16, cost_price: 120, received_at: sqlExpr("datetime('now', '-20 days')"), expiry_date: sqlExpr("date('now', '+150 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 8, batch_code: 'SLT-2026-A', qty_remaining: 22, qty_initial: 25, cost_price: 24, received_at: sqlExpr("datetime('now', '-12 days')"), expiry_date: sqlExpr("date('now', '+320 days')"), source: 'seed', notes: null },
  { sku_id: 9, batch_code: 'RIC-2026-A', qty_remaining: 18.5, qty_initial: 25, cost_price: 98, received_at: sqlExpr("datetime('now', '-8 days')"), expiry_date: sqlExpr("date('now', '+170 days')"), source: 'seed', notes: 'Loose sack' },
  { sku_id: 10, batch_code: 'DAL-2026-A', qty_remaining: 12, qty_initial: 20, cost_price: 136, received_at: sqlExpr("datetime('now', '-10 days')"), expiry_date: sqlExpr("date('now', '+160 days')"), source: 'seed', notes: 'Loose sack' },
  { sku_id: 11, batch_code: 'SUG-2026-A', qty_remaining: 4.5, qty_initial: 25, cost_price: 40, received_at: sqlExpr("datetime('now', '-14 days')"), expiry_date: sqlExpr("date('now', '+340 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 12, batch_code: 'MAG-2026-A', qty_remaining: 6, qty_initial: 48, cost_price: 12, received_at: sqlExpr("datetime('now', '-18 days')"), expiry_date: sqlExpr("date('now', '+210 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 13, batch_code: 'PRL-2026-A', qty_remaining: 32, qty_initial: 48, cost_price: 8.5, received_at: sqlExpr("datetime('now', '-9 days')"), expiry_date: sqlExpr("date('now', '+160 days')"), source: 'seed', notes: null },
  { sku_id: 14, batch_code: 'CLN-2026-A', qty_remaining: 48, qty_initial: 64, cost_price: 1.5, received_at: sqlExpr("datetime('now', '-20 days')"), expiry_date: sqlExpr("date('now', '+300 days')"), source: 'seed', notes: '3 pattas (16 sachets/patta)' },
  { sku_id: 15, batch_code: 'ENO-2026-A', qty_remaining: 24, qty_initial: 30, cost_price: 8, received_at: sqlExpr("datetime('now', '-15 days')"), expiry_date: sqlExpr("date('now', '+310 days')"), source: 'seed', notes: '4 pattas (6 sachets/patta)' },
  { sku_id: 16, batch_code: 'TEA-2026-A', qty_remaining: 2, qty_initial: 12, cost_price: 142, received_at: sqlExpr("datetime('now', '-22 days')"), expiry_date: sqlExpr("date('now', '+290 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 17, batch_code: 'SRF-2026-A', qty_remaining: 11, qty_initial: 15, cost_price: 122, received_at: sqlExpr("datetime('now', '-14 days')"), expiry_date: sqlExpr("date('now', '+320 days')"), source: 'seed', notes: null },
  { sku_id: 18, batch_code: 'THM-2026-A', qty_remaining: 16, qty_initial: 24, cost_price: 34, received_at: sqlExpr("datetime('now', '-6 days')"), expiry_date: sqlExpr("date('now', '+120 days')"), source: 'seed', notes: '1+ peti in chiller' },
  { sku_id: 19, batch_code: 'QUN-DEAD-01', qty_remaining: 9, qty_initial: 10, cost_price: 205, received_at: sqlExpr("datetime('now', '-65 days')"), expiry_date: sqlExpr("date('now', '+110 days')"), source: 'seed', notes: 'Dead stock — 42 days idle' },
  { sku_id: 20, batch_code: 'PCK-DEAD-01', qty_remaining: 7, qty_initial: 8, cost_price: 195, received_at: sqlExpr("datetime('now', '-60 days')"), expiry_date: sqlExpr("date('now', '+95 days')"), source: 'seed', notes: 'Dead stock — 38 days idle' },
  { sku_id: 21, batch_code: 'CURD-OLD-01', qty_remaining: 6, qty_initial: 12, cost_price: 33, received_at: sqlExpr("datetime('now', '-3 days')"), expiry_date: sqlExpr("date('now', '+2 days')"), source: 'seed', notes: 'Expiring in 2 days — sell first (FEFO)' },
  { sku_id: 21, batch_code: 'CURD-NEW-02', qty_remaining: 14, qty_initial: 16, cost_price: 33, received_at: sqlExpr("datetime('now', '-3 hours')"), expiry_date: sqlExpr("date('now', '+7 days')"), source: 'seed', notes: 'Fresh cold-chain crate' },
  { sku_id: 22, batch_code: 'GHE-2026-A', qty_remaining: 10, qty_initial: 12, cost_price: 305, received_at: sqlExpr("datetime('now', '-12 days')"), expiry_date: sqlExpr("date('now', '+190 days')"), source: 'seed', notes: null },
  { sku_id: 23, batch_code: 'COF-2026-A', qty_remaining: 9, qty_initial: 12, cost_price: 312, received_at: sqlExpr("datetime('now', '-10 days')"), expiry_date: sqlExpr("date('now', '+260 days')"), source: 'seed', notes: null },
  { sku_id: 24, batch_code: 'LAY-2026-A', qty_remaining: 7, qty_initial: 40, cost_price: 16.5, received_at: sqlExpr("datetime('now', '-15 days')"), expiry_date: sqlExpr("date('now', '+70 days')"), source: 'seed', notes: 'Low stock' },
  { sku_id: 25, batch_code: 'GDD-2026-A', qty_remaining: 22, qty_initial: 24, cost_price: 38, received_at: sqlExpr("datetime('now', '-7 days')"), expiry_date: sqlExpr("date('now', '+135 days')"), source: 'seed', notes: null },
  { sku_id: 26, batch_code: 'SLK-2026-A', qty_remaining: 14, qty_initial: 18, cost_price: 166, received_at: sqlExpr("datetime('now', '-8 days')"), expiry_date: sqlExpr("date('now', '+150 days')"), source: 'seed', notes: null },
  { sku_id: 27, batch_code: 'DOV-2026-A', qty_remaining: 18, qty_initial: 24, cost_price: 57, received_at: sqlExpr("datetime('now', '-14 days')"), expiry_date: sqlExpr("date('now', '+420 days')"), source: 'seed', notes: null },
  { sku_id: 28, batch_code: 'HRP-2026-A', qty_remaining: 11, qty_initial: 12, cost_price: 91, received_at: sqlExpr("datetime('now', '-16 days')"), expiry_date: sqlExpr("date('now', '+510 days')"), source: 'seed', notes: null },
  { sku_id: 29, batch_code: 'COK-2026-A', qty_remaining: 20, qty_initial: 24, cost_price: 34, received_at: sqlExpr("datetime('now', '-5 days')"), expiry_date: sqlExpr("date('now', '+115 days')"), source: 'seed', notes: 'Chilled beverage rack' },
  { sku_id: 30, batch_code: 'RDB-2026-A', qty_remaining: 4, qty_initial: 24, cost_price: 102, received_at: sqlExpr("datetime('now', '-11 days')"), expiry_date: sqlExpr("date('now', '+240 days')"), source: 'seed', notes: 'Low stock — chiller top shelf' },
];

const SEED_CUSTOMERS: SeedCustomer[] = [
  { id: 1, name: 'Sharma ji', aliases: '["sharma","sharma ji","ramesh sharma","sharmaji"]', phone: '+919870011122', phone_country_code: '+91', phone_number: '9870011122', email: 'ramesh.sharma@mail.in', address: 'Flat 302, Shanti Niketan', gstin: '', khata_balance: 485, credit_limit: 5000, last_transaction_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 2, name: 'Sunita Aunty', aliases: '["sunita","sunita aunty","sunita ji","verma ji"]', phone: '+919870022233', phone_country_code: '+91', phone_number: '9870022233', email: 'sunita.lane4@mail.in', address: 'House 14, Lane 4', gstin: '', khata_balance: 210, credit_limit: 3000, last_transaction_at: sqlExpr("datetime('now', '-2 days')") },
  { id: 3, name: 'Patel Bhai', aliases: '["patel","patel bhai","kiran patel","patelji"]', phone: '+919870033344', phone_country_code: '+91', phone_number: '9870033344', email: 'kiran.patel@mail.in', address: 'Near Auto Stand', gstin: '', khata_balance: 840, credit_limit: 5000, last_transaction_at: sqlExpr("datetime('now', '-6 hours')") },
  { id: 4, name: 'Mehta Family', aliases: '["mehta","mehta ji","anil mehta","mehta family"]', phone: '+919870044455', phone_country_code: '+91', phone_number: '9870044455', email: 'anil.mehta@mail.in', address: 'Block B, Tower 2', gstin: '', khata_balance: 120, credit_limit: 4000, last_transaction_at: sqlExpr("datetime('now', '-3 days')") },
  { id: 5, name: 'Raju Chaiwala', aliases: '["raju","raju bhai","raju chaiwala","chaiwala"]', phone: '+919870055566', phone_country_code: '+91', phone_number: '9870055566', email: 'raju.tea@mail.in', address: 'Corner Tea Stall', gstin: '', khata_balance: 650, credit_limit: 3500, last_transaction_at: sqlExpr("datetime('now', '-5 hours')") },
  { id: 6, name: 'Cafe BrewHaus Pune', aliases: '["brewhaus","cafe brewhaus","brewhaus pune","cafe"]', phone: '+919823110044', phone_country_code: '+91', phone_number: '9823110044', email: 'orders@brewhaus.in', address: 'Lane 7, Koregaon Park, Pune', gstin: '27AABCB4512K1Z4', khata_balance: 1850, credit_limit: 15000, last_transaction_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 7, name: 'Deshmukh Catering Services', aliases: '["deshmukh","deshmukh catering","catering"]', phone: '+919822449900', phone_country_code: '+91', phone_number: '9822449900', email: 'billing@deshmukhcatering.in', address: 'Plot 19, Shivajinagar, Pune', gstin: '27AAECD8821M1Z8', khata_balance: 3400, credit_limit: 25000, last_transaction_at: sqlExpr("datetime('now', '-2 days')") },
  { id: 8, name: 'Kulkarni Household', aliases: '["kulkarni","kulkarni family","kulkarni household"]', phone: '+919850123498', phone_country_code: '+91', phone_number: '9850123498', email: 'kulkarni.home@mail.in', address: 'Bungalow 8, Prabhat Road', gstin: '', khata_balance: 320, credit_limit: 5000, last_transaction_at: sqlExpr("datetime('now', '-3 days')") },
  { id: 9, name: 'Zenith Co-Working Pantry', aliases: '["zenith","zenith coworking","zenith pantry","pantry"]', phone: '+919765432188', phone_country_code: '+91', phone_number: '9765432188', email: 'ops@zenithspace.in', address: 'Floor 4, Baner Tech Park, Pune', gstin: '27AADCZ9910P1Z2', khata_balance: 960, credit_limit: 20000, last_transaction_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 10, name: 'Verma Medical & General', aliases: '["verma medical","verma pharmacy","verma general"]', phone: '+919890665544', phone_country_code: '+91', phone_number: '9890665544', email: 'verma.med@mail.in', address: 'Shop 5, FC Road, Pune', gstin: '27AABFV3319R1Z5', khata_balance: 0, credit_limit: 10000, last_transaction_at: sqlExpr("datetime('now', '-4 days')") },
];

const SEED_TRANSACTIONS: SeedTx[] = [
  { tx_type: 'sale_cash', customer_id: null, total_amount: 301, transcript: '1 Aashirvaad atta aur 2 Tata namak cash', summary: 'Sold 1 bag Aashirvaad Atta + 2 pack Tata Salt (Cash)', items: [{ sku_id: 6, sku_name: 'Aashirvaad Shudh Chakki Atta 5kg', qty: 1, unit: 'bag', unit_price: 245, line_total: 245 }, { sku_id: 8, sku_name: 'Tata Salt Iodised 1kg', qty: 2, unit: 'pack', unit_price: 28, line_total: 56 }], created_at: sqlExpr("date('now', '-13 days') || ' 10:15:00'") },
  { tx_type: 'sale_upi', customer_id: null, total_amount: 177, transcript: '1 Fortune oil aur 3 Maggi UPI se', summary: 'Sold 1 pouch Fortune Oil + 3 pack Maggi Noodles (via UPI)', items: [{ sku_id: 7, sku_name: 'Fortune Sunlite Refined Oil 1L', qty: 1, unit: 'pouch', unit_price: 135, line_total: 135 }, { sku_id: 12, sku_name: 'Maggi 2-Minute Masala Noodles 70g', qty: 3, unit: 'pack', unit_price: 14, line_total: 42 }], created_at: sqlExpr("date('now', '-13 days') || ' 18:20:00'") },
  { tx_type: 'sale_khata', customer_id: 6, total_amount: 700, transcript: 'Cafe BrewHaus 10 Amul milk, 1 Nescafe, 1 Amul butter khata', summary: 'Sold 10 pouch Amul Taaza Milk + 1 jar Nescafe Coffee + 1 pack Amul Butter to Cafe BrewHaus Pune (Khata)', items: [{ sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty: 10, unit: 'pouch', unit_price: 28, line_total: 280 }, { sku_id: 23, sku_name: 'Nescafe Classic Coffee 100g', qty: 1, unit: 'jar', unit_price: 360, line_total: 360 }, { sku_id: 4, sku_name: 'Amul Pasteurised Butter 100g', qty: 1, unit: 'pack', unit_price: 60, line_total: 60 }], created_at: sqlExpr("date('now', '-12 days') || ' 09:40:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 216, transcript: "2 Dove soap aur 4 Lay's magic masala cash", summary: "Sold 2 bar Dove Soap + 4 pack Lay's Magic Masala (Cash)", items: [{ sku_id: 27, sku_name: 'Dove Cream Beauty Bar 100g', qty: 2, unit: 'bar', unit_price: 68, line_total: 136 }, { sku_id: 24, sku_name: "Lay's India's Magic Masala 50g", qty: 4, unit: 'pack', unit_price: 20, line_total: 80 }], created_at: sqlExpr("date('now', '-12 days') || ' 17:05:00'") },
  { tx_type: 'sale_upi', customer_id: 8, total_amount: 315, transcript: 'Kulkarni Household 2 kg Basmati Rice, 1 Good Day, 3 Parle-G card', summary: 'Sold 2 kg India Gate Basmati Rice + 1 pack Britannia Good Day + 3 pack Parle-G to Kulkarni Household (via Card)', items: [{ sku_id: 9, sku_name: 'India Gate Basmati Rice (Loose)', qty: 2, unit: 'kg', unit_price: 120, line_total: 240 }, { sku_id: 25, sku_name: 'Britannia Good Day Cashew 200g', qty: 1, unit: 'pack', unit_price: 45, line_total: 45 }, { sku_id: 13, sku_name: 'Parle-G Gold Biscuits 100g', qty: 3, unit: 'pack', unit_price: 10, line_total: 30 }], created_at: sqlExpr("date('now', '-11 days') || ' 11:10:00'") },
  { tx_type: 'khata_payment', customer_id: 2, total_amount: 250, transcript: 'Sunita Aunty ne 250 rupay cash jama kiye', summary: 'Received ₹250 Khata payment (via Cash) from Sunita Aunty (new balance ₹210)', items: [], created_at: sqlExpr("date('now', '-11 days') || ' 19:30:00'") },
  { tx_type: 'sale_khata', customer_id: 7, total_amount: 1120, transcript: 'Deshmukh Catering 5 kg rice, 2 kg toor dal, 20 Parle-G khata', summary: 'Sold 5 kg India Gate Basmati Rice + 2 kg Toor Dal + 20 pack Parle-G to Deshmukh Catering Services (Khata)', items: [{ sku_id: 9, sku_name: 'India Gate Basmati Rice (Loose)', qty: 5, unit: 'kg', unit_price: 120, line_total: 600 }, { sku_id: 10, sku_name: 'Toor Dal Arhar (Loose)', qty: 2, unit: 'kg', unit_price: 160, line_total: 320 }, { sku_id: 13, sku_name: 'Parle-G Gold Biscuits 100g', qty: 20, unit: 'pack', unit_price: 10, line_total: 200 }], created_at: sqlExpr("date('now', '-10 days') || ' 08:50:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 250, transcript: '2 Red Bull cash', summary: 'Sold 2 can Red Bull Energy Drink (Cash)', items: [{ sku_id: 30, sku_name: 'Red Bull Energy Drink 250ml', qty: 2, unit: 'can', unit_price: 125, line_total: 250 }], created_at: sqlExpr("date('now', '-10 days') || ' 16:45:00'") },
  { tx_type: 'sale_upi', customer_id: null, total_amount: 303, transcript: '1 Cadbury Silk aur 1 Harpic UPI', summary: 'Sold 1 bar Cadbury Dairy Milk Silk + 1 bottle Harpic PowerPlus (via UPI)', items: [{ sku_id: 26, sku_name: 'Cadbury Dairy Milk Silk 130g', qty: 1, unit: 'bar', unit_price: 195, line_total: 195 }, { sku_id: 28, sku_name: 'Harpic PowerPlus Disinfectant 500ml', qty: 1, unit: 'bottle', unit_price: 108, line_total: 108 }], created_at: sqlExpr("date('now', '-9 days') || ' 12:20:00'") },
  { tx_type: 'sale_khata', customer_id: 9, total_amount: 495, transcript: 'Zenith Pantry 1 Nescafe aur 3 Good Day khata', summary: 'Sold 1 jar Nescafe Coffee + 3 pack Britannia Good Day to Zenith Co-Working Pantry (Khata)', items: [{ sku_id: 23, sku_name: 'Nescafe Classic Coffee 100g', qty: 1, unit: 'jar', unit_price: 360, line_total: 360 }, { sku_id: 25, sku_name: 'Britannia Good Day Cashew 200g', qty: 3, unit: 'pack', unit_price: 45, line_total: 135 }], created_at: sqlExpr("date('now', '-9 days') || ' 20:10:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 340, transcript: '1 Amul pure ghee 500ml cash', summary: 'Sold 1 tin Amul Pure Ghee 500ml (Cash)', items: [{ sku_id: 22, sku_name: 'Amul Pure Ghee 500ml', qty: 1, unit: 'tin', unit_price: 340, line_total: 340 }], created_at: sqlExpr("date('now', '-8 days') || ' 10:00:00'") },
  { tx_type: 'khata_payment', customer_id: 7, total_amount: 1500, transcript: 'Deshmukh Catering 1500 bank transfer jama', summary: 'Received ₹1500 Khata payment (via Bank Transfer) from Deshmukh Catering Services', items: [], created_at: sqlExpr("date('now', '-8 days') || ' 18:15:00'") },
  { tx_type: 'sale_upi', customer_id: 10, total_amount: 452, transcript: 'Verma Medical 2 Harpic, 10 Eno sachet, 2 Dove soap bank transfer', summary: 'Sold 2 bottle Harpic + 10 sachet Eno + 2 bar Dove Soap to Verma Medical & General (via Bank Transfer)', items: [{ sku_id: 28, sku_name: 'Harpic PowerPlus Disinfectant 500ml', qty: 2, unit: 'bottle', unit_price: 108, line_total: 216 }, { sku_id: 15, sku_name: 'Eno Lemon Fruit Salt Sachet', qty: 10, unit: 'sachet', unit_price: 10, line_total: 100 }, { sku_id: 27, sku_name: 'Dove Cream Beauty Bar 100g', qty: 2, unit: 'bar', unit_price: 68, line_total: 136 }], created_at: sqlExpr("date('now', '-7 days') || ' 09:30:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 196, transcript: '2 Amul dahi, 2 Amul milk, 1 Amul butter cash', summary: 'Sold 2 cup Amul Masti Dahi + 2 pouch Amul Milk + 1 pack Amul Butter (Cash)', items: [{ sku_id: 21, sku_name: 'Amul Masti Dahi 400g', qty: 2, unit: 'cup', unit_price: 40, line_total: 80 }, { sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty: 2, unit: 'pouch', unit_price: 28, line_total: 56 }, { sku_id: 4, sku_name: 'Amul Pasteurised Butter 100g', qty: 1, unit: 'pack', unit_price: 60, line_total: 60 }], created_at: sqlExpr("date('now', '-7 days') || ' 17:40:00'") },
  { tx_type: 'sale_khata', customer_id: 3, total_amount: 344, transcript: 'Patel Bhai 4 Thums Up, 3 Coca-Cola, 1 Britannia bread khata', summary: 'Sold 4 bottle Thums Up + 3 bottle Coca-Cola + 1 loaf Britannia Bread to Patel Bhai (Khata)', items: [{ sku_id: 18, sku_name: 'Thums Up Cold Drink 750ml', qty: 4, unit: 'bottle', unit_price: 42, line_total: 168 }, { sku_id: 29, sku_name: 'Coca-Cola Original 750ml', qty: 3, unit: 'bottle', unit_price: 42, line_total: 126 }, { sku_id: 3, sku_name: 'Britannia Brown Bread 400g', qty: 1, unit: 'loaf', unit_price: 50, line_total: 50 }], created_at: sqlExpr("date('now', '-6 days') || ' 11:25:00'") },
  { tx_type: 'sale_upi', customer_id: null, total_amount: 271, transcript: '1 Tata Tea Gold, 2 kg cheeni, 1 Maggi UPI', summary: 'Sold 1 pack Tata Tea Gold + 2 kg Sugar + 1 pack Maggi (via UPI)', items: [{ sku_id: 16, sku_name: 'Tata Tea Gold 250g', qty: 1, unit: 'pack', unit_price: 165, line_total: 165 }, { sku_id: 11, sku_name: 'Refined Sugar / Cheeni (Loose)', qty: 2, unit: 'kg', unit_price: 46, line_total: 92 }, { sku_id: 12, sku_name: 'Maggi 2-Minute Masala Noodles 70g', qty: 1, unit: 'pack', unit_price: 14, line_total: 14 }], created_at: sqlExpr("date('now', '-6 days') || ' 19:00:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 238, transcript: '1 Surf Excel aur 14 ande cash', summary: 'Sold 1 pack Surf Excel Quick Wash + 14 pcs Farm Eggs (Cash)', items: [{ sku_id: 17, sku_name: 'Surf Excel Quick Wash 1kg', qty: 1, unit: 'pack', unit_price: 140, line_total: 140 }, { sku_id: 5, sku_name: 'Fresh Farm White Eggs', qty: 14, unit: 'pcs', unit_price: 7, line_total: 98 }], created_at: sqlExpr("date('now', '-5 days') || ' 10:50:00'") },
  { tx_type: 'khata_payment', customer_id: 6, total_amount: 900, transcript: 'Cafe BrewHaus ne 900 UPI se jama kiye', summary: 'Received ₹900 Khata payment (via UPI) from Cafe BrewHaus Pune', items: [], created_at: sqlExpr("date('now', '-5 days') || ' 16:35:00'") },
  { tx_type: 'sale_upi', customer_id: 10, total_amount: 535, transcript: 'Verma Medical 1 Amul ghee aur 1 Cadbury Silk card', summary: 'Sold 1 tin Amul Pure Ghee + 1 bar Cadbury Dairy Milk Silk to Verma Medical & General (via Card)', items: [{ sku_id: 22, sku_name: 'Amul Pure Ghee 500ml', qty: 1, unit: 'tin', unit_price: 340, line_total: 340 }, { sku_id: 26, sku_name: 'Cadbury Dairy Milk Silk 130g', qty: 1, unit: 'bar', unit_price: 195, line_total: 195 }], created_at: sqlExpr("date('now', '-4 days') || ' 09:15:00'") },
  { tx_type: 'sale_khata', customer_id: 8, total_amount: 320, transcript: 'Kulkarni Household 1 kg toor dal, 1 kg rice, 1 Amul dahi khata', summary: 'Sold 1 kg Toor Dal + 1 kg Basmati Rice + 1 cup Amul Masti Dahi to Kulkarni Household (Khata)', items: [{ sku_id: 10, sku_name: 'Toor Dal Arhar (Loose)', qty: 1, unit: 'kg', unit_price: 160, line_total: 160 }, { sku_id: 9, sku_name: 'India Gate Basmati Rice (Loose)', qty: 1, unit: 'kg', unit_price: 120, line_total: 120 }, { sku_id: 21, sku_name: 'Amul Masti Dahi 400g', qty: 1, unit: 'cup', unit_price: 40, line_total: 40 }], created_at: sqlExpr("date('now', '-4 days') || ' 18:45:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 212, transcript: "3 Coca-Cola, 2 Lay's, 1 kg cheeni cash", summary: "Sold 3 bottle Coca-Cola + 2 pack Lay's Magic Masala + 1 kg Sugar (Cash)", items: [{ sku_id: 29, sku_name: 'Coca-Cola Original 750ml', qty: 3, unit: 'bottle', unit_price: 42, line_total: 126 }, { sku_id: 24, sku_name: "Lay's India's Magic Masala 50g", qty: 2, unit: 'pack', unit_price: 20, line_total: 40 }, { sku_id: 11, sku_name: 'Refined Sugar / Cheeni (Loose)', qty: 1, unit: 'kg', unit_price: 46, line_total: 46 }], created_at: sqlExpr("date('now', '-3 days') || ' 11:40:00'") },
  { tx_type: 'sale_khata', customer_id: 7, total_amount: 878, transcript: 'Deshmukh Catering 2 atta, 2 Fortune oil, 1 MD milk, 1 bread khata', summary: 'Sold 2 bag Aashirvaad Atta + 2 pouch Fortune Oil + 1 pouch Mother Dairy Milk + 1 loaf Bread to Deshmukh Catering Services (Khata)', items: [{ sku_id: 6, sku_name: 'Aashirvaad Shudh Chakki Atta 5kg', qty: 2, unit: 'bag', unit_price: 245, line_total: 490 }, { sku_id: 7, sku_name: 'Fortune Sunlite Refined Oil 1L', qty: 2, unit: 'pouch', unit_price: 135, line_total: 270 }, { sku_id: 2, sku_name: 'Mother Dairy Full Cream Milk 1L', qty: 1, unit: 'pouch', unit_price: 68, line_total: 68 }, { sku_id: 3, sku_name: 'Britannia Brown Bread 400g', qty: 1, unit: 'loaf', unit_price: 50, line_total: 50 }], created_at: sqlExpr("date('now', '-3 days') || ' 17:20:00'") },
  { tx_type: 'sale_upi', customer_id: 5, total_amount: 445, transcript: 'Raju Chaiwala 10 Amul milk aur 1 Tata Tea UPI', summary: 'Sold 10 pouch Amul Taaza Milk + 1 pack Tata Tea Gold to Raju Chaiwala (via UPI)', items: [{ sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty: 10, unit: 'pouch', unit_price: 28, line_total: 280 }, { sku_id: 16, sku_name: 'Tata Tea Gold 250g', qty: 1, unit: 'pack', unit_price: 165, line_total: 165 }], created_at: sqlExpr("date('now', '-2 days') || ' 10:10:00'") },
  { tx_type: 'khata_payment', customer_id: 1, total_amount: 300, transcript: 'Sharma ji ne 300 rupay UPI se jama kiye', summary: 'Received ₹300 Khata payment (via UPI) from Sharma ji', items: [], created_at: sqlExpr("date('now', '-2 days') || ' 19:05:00'") },
  { tx_type: 'sale_khata', customer_id: 9, total_amount: 465, transcript: "Zenith Pantry 2 Red Bull, 1 Cadbury Silk, 1 Lay's khata", summary: "Sold 2 can Red Bull + 1 bar Cadbury Dairy Milk Silk + 1 pack Lay's to Zenith Co-Working Pantry (Khata)", items: [{ sku_id: 30, sku_name: 'Red Bull Energy Drink 250ml', qty: 2, unit: 'can', unit_price: 125, line_total: 250 }, { sku_id: 26, sku_name: 'Cadbury Dairy Milk Silk 130g', qty: 1, unit: 'bar', unit_price: 195, line_total: 195 }, { sku_id: 24, sku_name: "Lay's India's Magic Masala 50g", qty: 1, unit: 'pack', unit_price: 20, line_total: 20 }], created_at: sqlExpr("date('now', '-1 day') || ' 09:50:00'") },
  { tx_type: 'sale_upi', customer_id: null, total_amount: 260, transcript: '2 Harpic aur 22 Clinic Plus sachet UPI', summary: 'Sold 2 bottle Harpic PowerPlus + 22 sachet Clinic Plus Shampoo (via UPI)', items: [{ sku_id: 28, sku_name: 'Harpic PowerPlus Disinfectant 500ml', qty: 2, unit: 'bottle', unit_price: 108, line_total: 216 }, { sku_id: 14, sku_name: 'Clinic Plus Shampoo Sachet 6ml', qty: 22, unit: 'sachet', unit_price: 2, line_total: 44 }], created_at: sqlExpr("date('now', '-1 day') || ' 18:10:00'") },
  { tx_type: 'sale_khata', customer_id: 1, total_amount: 106, transcript: 'Sharma ji ko 2 Amul milk aur 1 Britannia bread khate mein', summary: 'Sold 2 pouch Amul Taaza Milk + 1 loaf Britannia Bread to Sharma ji (Credit)', items: [{ sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty: 2, unit: 'pouch', unit_price: 28, line_total: 56 }, { sku_id: 3, sku_name: 'Britannia Brown Bread 400g', qty: 1, unit: 'loaf', unit_price: 50, line_total: 50 }], created_at: sqlExpr("date('now') || ' 09:10:00'") },
  { tx_type: 'sale_cash', customer_id: null, total_amount: 84, transcript: '1 darjan ande cash', summary: 'Sold 12 pcs Fresh Farm White Eggs (Cash)', items: [{ sku_id: 5, sku_name: 'Fresh Farm White Eggs', qty: 12, unit: 'pcs', unit_price: 7, line_total: 84 }], created_at: sqlExpr("datetime('now', '-1 hour')") },
];

const SEED_DEALS: SeedDeal[] = [
  { title: 'Shanti Niketan Monthly Grocery Subscription', customer_id: 1, customer_name: 'Sharma ji', stage: 'proposal', expected_revenue: 18500, probability: 75, priority: 'high', expected_close_date: sqlExpr("date('now', '+4 days')"), notes: 'Monthly recurring staples + dairy bundle for 4 flats' },
  { title: 'Corner Stall Daily Milk & Tea Supply', customer_id: 5, customer_name: 'Raju Chaiwala', stage: 'won', expected_revenue: 12400, probability: 100, priority: 'high', expected_close_date: sqlExpr("date('now', '-1 day')"), notes: '6 crates Amul milk + 8 packs Tata Tea weekly' },
  { title: 'Lane 4 Society Event Beverages & Snacks', customer_id: 2, customer_name: 'Sunita Aunty', stage: 'qualified', expected_revenue: 6800, probability: 50, priority: 'medium', expected_close_date: sqlExpr("date('now', '+7 days')"), notes: 'Cold drinks + Parle-G + Maggi bulk order' },
  { title: 'Auto Stand Drivers Refreshment Pack', customer_id: 3, customer_name: 'Patel Bhai', stage: 'new', expected_revenue: 4200, probability: 25, priority: 'low', expected_close_date: sqlExpr("date('now', '+10 days')"), notes: 'Weekly beverages and biscuits' },
  { title: 'Block B Corporate Pantry Monthly Refill', customer_id: 4, customer_name: 'Mehta Family', stage: 'proposal', expected_revenue: 15200, probability: 70, priority: 'high', expected_close_date: sqlExpr("date('now', '+3 days')"), notes: 'Tea, sugar, biscuits, and cleaning supplies' },
  { title: 'Koregaon Park Cafe Dairy & Coffee Retainer', customer_id: 6, customer_name: 'Cafe BrewHaus Pune', stage: 'won', expected_revenue: 28000, probability: 100, priority: 'high', expected_close_date: sqlExpr("date('now', '-2 days')"), notes: 'Daily Amul milk, butter, curd & Nescafe supply' },
  { title: 'Shivajinagar Wedding & Catering Bulk Grains', customer_id: 7, customer_name: 'Deshmukh Catering Services', stage: 'proposal', expected_revenue: 46500, probability: 75, priority: 'high', expected_close_date: sqlExpr("date('now', '+5 days')"), notes: 'Basmati rice, toor dal, pure ghee & oil crates' },
  { title: 'Baner Tech Park Co-Working Pantry Contract', customer_id: 9, customer_name: 'Zenith Co-Working Pantry', stage: 'qualified', expected_revenue: 22000, probability: 50, priority: 'medium', expected_close_date: sqlExpr("date('now', '+6 days')"), notes: 'Weekly coffee, Red Bull, biscuits & snack trays' },
];

const SEED_SALES_ORDERS: SeedSalesOrder[] = [
  { id: 1, order_number: 'SO-2026-001', customer_id: 5, customer_name: 'Raju Chaiwala', status: 'invoiced', items: [{ sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty: 20, unit: 'pouch', unit_price: 28, line_total: 560 }, { sku_id: 16, sku_name: 'Tata Tea Gold 250g', qty: 4, unit: 'pack', unit_price: 165, line_total: 660 }], subtotal: 1220, tax_amount: 61, total_amount: 1281, notes: 'Weekly stall delivery', created_at: sqlExpr("datetime('now', '-2 days')") },
  { id: 2, order_number: 'SO-2026-002', customer_id: 1, customer_name: 'Sharma ji', status: 'confirmed', items: [{ sku_id: 6, sku_name: 'Aashirvaad Shudh Chakki Atta 5kg', qty: 2, unit: 'bag', unit_price: 245, line_total: 490 }, { sku_id: 9, sku_name: 'India Gate Basmati Rice (Loose)', qty: 5, unit: 'kg', unit_price: 120, line_total: 600 }], subtotal: 1090, tax_amount: 54.5, total_amount: 1144.5, notes: 'Deliver evening 6 PM', created_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 3, order_number: 'SO-2026-003', customer_id: 4, customer_name: 'Mehta Family', status: 'quotation', items: [{ sku_id: 7, sku_name: 'Fortune Sunlite Refined Oil 1L', qty: 4, unit: 'pouch', unit_price: 135, line_total: 540 }, { sku_id: 17, sku_name: 'Surf Excel Quick Wash 1kg', qty: 3, unit: 'pack', unit_price: 140, line_total: 420 }], subtotal: 960, tax_amount: 48, total_amount: 1008, notes: 'Awaiting confirmation', created_at: sqlExpr("datetime('now', '-5 hours')") },
  { id: 4, order_number: 'SO-2026-004', customer_id: 6, customer_name: 'Cafe BrewHaus Pune', status: 'invoiced', items: [{ sku_id: 23, sku_name: 'Nescafe Classic Coffee 100g', qty: 4, unit: 'jar', unit_price: 360, line_total: 1440 }, { sku_id: 21, sku_name: 'Amul Masti Dahi 400g', qty: 10, unit: 'cup', unit_price: 40, line_total: 400 }], subtotal: 1771.43, tax_amount: 68.57, total_amount: 1840, notes: 'Koregaon Park morning crate', created_at: sqlExpr("datetime('now', '-5 days')") },
  { id: 5, order_number: 'SO-2026-005', customer_id: 7, customer_name: 'Deshmukh Catering Services', status: 'invoiced', items: [{ sku_id: 22, sku_name: 'Amul Pure Ghee 500ml', qty: 6, unit: 'tin', unit_price: 340, line_total: 2040 }, { sku_id: 9, sku_name: 'India Gate Basmati Rice (Loose)', qty: 10, unit: 'kg', unit_price: 120, line_total: 1200 }], subtotal: 3085.72, tax_amount: 154.28, total_amount: 3240, notes: 'Event prep dispatch', created_at: sqlExpr("datetime('now', '-4 days')") },
  { id: 6, order_number: 'SO-2026-006', customer_id: 9, customer_name: 'Zenith Co-Working Pantry', status: 'confirmed', items: [{ sku_id: 30, sku_name: 'Red Bull Energy Drink 250ml', qty: 6, unit: 'can', unit_price: 125, line_total: 750 }, { sku_id: 25, sku_name: 'Britannia Good Day Cashew 200g', qty: 8, unit: 'pack', unit_price: 45, line_total: 360 }], subtotal: 878.57, tax_amount: 231.43, total_amount: 1110, notes: 'Pantry chiller refill', created_at: sqlExpr("datetime('now', '-3 days')") },
  { id: 7, order_number: 'SO-2026-007', customer_id: 8, customer_name: 'Kulkarni Household', status: 'quotation', items: [{ sku_id: 27, sku_name: 'Dove Cream Beauty Bar 100g', qty: 4, unit: 'bar', unit_price: 68, line_total: 272 }, { sku_id: 28, sku_name: 'Harpic PowerPlus Disinfectant 500ml', qty: 2, unit: 'bottle', unit_price: 108, line_total: 216 }], subtotal: 413.56, tax_amount: 74.44, total_amount: 488, notes: 'Monthly home care basket', created_at: sqlExpr("datetime('now', '-1 day')") },
  { id: 8, order_number: 'SO-2026-008', customer_id: 10, customer_name: 'Verma Medical & General', status: 'invoiced', items: [{ sku_id: 15, sku_name: 'Eno Lemon Fruit Salt Sachet', qty: 24, unit: 'sachet', unit_price: 10, line_total: 240 }, { sku_id: 26, sku_name: 'Cadbury Dairy Milk Silk 130g', qty: 4, unit: 'bar', unit_price: 195, line_total: 780 }], subtotal: 889.56, tax_amount: 130.44, total_amount: 1020, notes: 'Counter B2B invoice', created_at: sqlExpr("datetime('now', '-6 days')") },
];

const SEED_INVOICES: SeedInvoice[] = [
  { invoice_number: 'INV-2026-001', sales_order_id: 1, customer_id: 5, customer_name: 'Raju Chaiwala', status: 'paid', items: SEED_SALES_ORDERS[0].items, subtotal: 1220, cgst_amount: 30.5, sgst_amount: 30.5, total_amount: 1281, amount_paid: 1281, due_date: sqlExpr("date('now', '+5 days')"), paid_at: sqlExpr("datetime('now', '-1 day')"), created_at: sqlExpr("datetime('now', '-2 days')") },
  { invoice_number: 'INV-2026-002', sales_order_id: 2, customer_id: 1, customer_name: 'Sharma ji', status: 'posted', items: SEED_SALES_ORDERS[1].items, subtotal: 1090, cgst_amount: 27.25, sgst_amount: 27.25, total_amount: 1144.5, amount_paid: 0, due_date: sqlExpr("date('now', '+7 days')"), paid_at: null, created_at: sqlExpr("datetime('now', '-1 day')") },
  { invoice_number: 'INV-2026-003', sales_order_id: null, customer_id: 3, customer_name: 'Patel Bhai', status: 'overdue', items: [{ sku_id: 18, sku_name: 'Thums Up Cold Drink 750ml', qty: 12, unit: 'bottle', unit_price: 42, line_total: 504 }, { sku_id: 13, sku_name: 'Parle-G Gold Biscuits 100g', qty: 20, unit: 'pack', unit_price: 10, line_total: 200 }], subtotal: 704, cgst_amount: 17.6, sgst_amount: 17.6, total_amount: 739.2, amount_paid: 0, due_date: sqlExpr("date('now', '-3 days')"), paid_at: null, created_at: sqlExpr("datetime('now', '-10 days')") },
  { invoice_number: 'INV-2026-004', sales_order_id: 4, customer_id: 6, customer_name: 'Cafe BrewHaus Pune', status: 'paid', items: SEED_SALES_ORDERS[3].items, subtotal: 1771.43, cgst_amount: 34.29, sgst_amount: 34.28, total_amount: 1840, amount_paid: 1840, due_date: sqlExpr("date('now', '+2 days')"), paid_at: sqlExpr("datetime('now', '-4 days')"), created_at: sqlExpr("datetime('now', '-5 days')") },
  { invoice_number: 'INV-2026-005', sales_order_id: 5, customer_id: 7, customer_name: 'Deshmukh Catering Services', status: 'posted', items: SEED_SALES_ORDERS[4].items, subtotal: 3085.72, cgst_amount: 77.14, sgst_amount: 77.14, total_amount: 3240, amount_paid: 0, due_date: sqlExpr("date('now', '+6 days')"), paid_at: null, created_at: sqlExpr("datetime('now', '-4 days')") },
  { invoice_number: 'INV-2026-006', sales_order_id: 6, customer_id: 9, customer_name: 'Zenith Co-Working Pantry', status: 'overdue', items: SEED_SALES_ORDERS[5].items, subtotal: 878.57, cgst_amount: 115.72, sgst_amount: 115.71, total_amount: 1110, amount_paid: 0, due_date: sqlExpr("date('now', '-2 days')"), paid_at: null, created_at: sqlExpr("datetime('now', '-9 days')") },
  { invoice_number: 'INV-2026-007', sales_order_id: 8, customer_id: 10, customer_name: 'Verma Medical & General', status: 'paid', items: SEED_SALES_ORDERS[7].items, subtotal: 889.56, cgst_amount: 65.22, sgst_amount: 65.22, total_amount: 1020, amount_paid: 1020, due_date: sqlExpr("date('now', '+4 days')"), paid_at: sqlExpr("datetime('now', '-5 days')"), created_at: sqlExpr("datetime('now', '-6 days')") },
  { invoice_number: 'INV-2026-008', sales_order_id: null, customer_id: 8, customer_name: 'Kulkarni Household', status: 'posted', items: [{ sku_id: 29, sku_name: 'Coca-Cola Original 750ml', qty: 6, unit: 'bottle', unit_price: 42, line_total: 252 }, { sku_id: 24, sku_name: "Lay's India's Magic Masala 50g", qty: 5, unit: 'pack', unit_price: 20, line_total: 100 }], subtotal: 275.24, cgst_amount: 38.38, sgst_amount: 38.38, total_amount: 352, amount_paid: 0, due_date: sqlExpr("date('now', '+5 days')"), paid_at: null, created_at: sqlExpr("datetime('now', '-2 days')") },
];

const SEED_STOCK_MOVES: SeedStockMove[] = [
  { reference: 'WH/IN/001', move_type: 'receipt', sku_id: 1, sku_name: 'Amul Taaza Toned Milk 500ml', qty_delta: 24, location_from: 'Mahavir Dairy', location_to: 'Cold Chiller A', reason: 'Morning crate delivery', created_at: sqlExpr("datetime('now', '-3 hours')") },
  { reference: 'WH/IN/002', move_type: 'receipt', sku_id: 3, sku_name: 'Britannia Brown Bread 400g', qty_delta: 10, location_from: 'Mahavir Dairy', location_to: 'Bakery Rack B', reason: 'Fresh bakery drop', created_at: sqlExpr("datetime('now', '-4 hours')") },
  { reference: 'WH/OUT/001', move_type: 'delivery', sku_id: 5, sku_name: 'Fresh Farm White Eggs', qty_delta: -12, location_from: 'Cold Chiller A', location_to: 'Customer Counter', reason: 'Counter sale #2', created_at: sqlExpr("datetime('now', '-3 hours')") },
  { reference: 'WH/ADJ/001', move_type: 'adjustment', sku_id: 11, sku_name: 'Refined Sugar / Cheeni (Loose)', qty_delta: -0.5, location_from: 'Grain Bins', location_to: 'Inventory Loss', reason: 'Cycle count reconciliation', created_at: sqlExpr("datetime('now', '-1 day')") },
  { reference: 'WH/IN/003', move_type: 'receipt', sku_id: 21, sku_name: 'Amul Masti Dahi 400g', qty_delta: 16, location_from: 'Sahyadri Cold Chain', location_to: 'Cold Chiller A', reason: 'Fresh dairy crate', created_at: sqlExpr("datetime('now', '-3 hours')") },
  { reference: 'WH/IN/004', move_type: 'receipt', sku_id: 22, sku_name: 'Amul Pure Ghee 500ml', qty_delta: 12, location_from: 'Sahyadri Cold Chain', location_to: 'Dairy Shelf B', reason: 'Wholesale replenishment', created_at: sqlExpr("datetime('now', '-12 days')") },
  { reference: 'WH/IN/005', move_type: 'receipt', sku_id: 23, sku_name: 'Nescafe Classic Coffee 100g', qty_delta: 12, location_from: 'Sahyadri Cold Chain', location_to: 'Beverage Aisle', reason: 'Weekly coffee restock', created_at: sqlExpr("datetime('now', '-10 days')") },
  { reference: 'WH/OUT/002', move_type: 'delivery', sku_id: 27, sku_name: 'Dove Cream Beauty Bar 100g', qty_delta: -4, location_from: 'Personal Care Rack', location_to: 'Customer Counter', reason: 'B2B counter pickup', created_at: sqlExpr("datetime('now', '-7 days')") },
  { reference: 'WH/OUT/003', move_type: 'delivery', sku_id: 29, sku_name: 'Coca-Cola Original 750ml', qty_delta: -6, location_from: 'Beverage Cooler', location_to: 'Customer Counter', reason: 'Chilled bottle sales', created_at: sqlExpr("datetime('now', '-3 days')") },
  { reference: 'WH/ADJ/002', move_type: 'adjustment', sku_id: 30, sku_name: 'Red Bull Energy Drink 250ml', qty_delta: -2, location_from: 'Beverage Cooler', location_to: 'Sample Promo', reason: 'Tasting counter promo', created_at: sqlExpr("datetime('now', '-1 day')") },
];

function remapItemsJson(items: SeedTxItem[], skuMap: Map<number, number>): string {
  return JSON.stringify(
    items.map((it) => ({
      ...it,
      sku_id: skuMap.get(it.sku_id) ?? it.sku_id,
    }))
  );
}

/**
 * Additively inserts any missing showcase records into the database without deleting user data.
 * Safe when user records already occupy lower primary keys (e.g. id=1 after a wipe).
 */
export async function topUpDemoDataOnAdapter(db: DbAdapter): Promise<TopUpDemoResult> {
  // 1. Suppliers
  const existingSuppliers = await db.all<{ id: number; name: string }>('SELECT id, name FROM suppliers');
  const usedSupIds = new Set(existingSuppliers.map((r) => Number(r.id)));
  const supByName = new Map(existingSuppliers.map((r) => [r.name.trim().toLowerCase(), Number(r.id)]));
  const supMap = new Map<number, number>();
  const batchSql: string[] = [];

  for (const sup of SEED_SUPPLIERS) {
    const foundId = supByName.get(sup.name.trim().toLowerCase());
    if (foundId) {
      supMap.set(sup.id, foundId);
      continue;
    }
    if (!usedSupIds.has(sup.id)) {
      usedSupIds.add(sup.id);
      supMap.set(sup.id, sup.id);
      batchSql.push(
        `INSERT INTO suppliers (id, name, contact_name, whatsapp_phone, category, lead_time_days) VALUES (${sqlNum(sup.id)}, ${sqlStr(sup.name)}, ${sqlStr(sup.contact_name)}, ${sqlStr(sup.whatsapp_phone)}, ${sqlStr(sup.category)}, ${sqlNum(sup.lead_time_days)});`
      );
    } else {
      const res = await db.run(
        `INSERT INTO suppliers (name, contact_name, whatsapp_phone, category, lead_time_days) VALUES (?, ?, ?, ?, ?)`,
        [sup.name, sup.contact_name, sup.whatsapp_phone, sup.category, sup.lead_time_days]
      );
      usedSupIds.add(res.lastInsertRowid);
      supMap.set(sup.id, res.lastInsertRowid);
    }
  }

  // 2. SKUs
  const existingSkus = await db.all<{ id: number; sku_code: string; name: string }>(
    'SELECT id, sku_code, name FROM skus'
  );
  const usedSkuIds = new Set(existingSkus.map((r) => Number(r.id)));
  const skuByCode = new Map(existingSkus.map((r) => [r.sku_code.trim().toLowerCase(), Number(r.id)]));
  const skuByName = new Map(existingSkus.map((r) => [r.name.trim().toLowerCase(), Number(r.id)]));
  const skuMap = new Map<number, number>();

  for (const sku of SEED_SKUS) {
    const foundId =
      skuByCode.get(sku.sku_code.trim().toLowerCase()) ?? skuByName.get(sku.name.trim().toLowerCase());
    if (foundId) {
      skuMap.set(sku.id, foundId);
      continue;
    }
    const mappedSupId = supMap.get(sku.supplier_id) ?? sku.supplier_id;
    if (!usedSkuIds.has(sku.id)) {
      usedSkuIds.add(sku.id);
      skuMap.set(sku.id, sku.id);
      batchSql.push(
        `INSERT INTO skus (id, sku_code, name, hinglish_aliases, category, base_unit, selling_price, cost_price, gst_rate, hsn_code, reorder_point, reorder_qty, default_shelf_life_days, units_per_patta, units_per_peti, supplier_id, last_sold_at) VALUES (${sqlNum(sku.id)}, ${sqlStr(sku.sku_code)}, ${sqlStr(sku.name)}, ${sqlStr(sku.hinglish_aliases)}, ${sqlStr(sku.category)}, ${sqlStr(sku.base_unit)}, ${sqlNum(sku.selling_price)}, ${sqlNum(sku.cost_price)}, ${sqlNum(sku.gst_rate)}, ${sqlStr(sku.hsn_code)}, ${sqlNum(sku.reorder_point)}, ${sqlNum(sku.reorder_qty)}, ${sqlNum(sku.default_shelf_life_days)}, ${sqlNum(sku.units_per_patta)}, ${sqlNum(sku.units_per_peti)}, ${sqlNum(mappedSupId)}, ${sqlVal(sku.last_sold_at)});`
      );
    } else {
      // Flush pending supplier inserts first so FK references succeed if mappedSupId was in batchSql
      if (batchSql.length > 0) {
        await db.exec(batchSql.join('\n'));
        batchSql.length = 0;
      }
      const res = await db.run(
        `INSERT INTO skus (sku_code, name, hinglish_aliases, category, base_unit, selling_price, cost_price, gst_rate, hsn_code, reorder_point, reorder_qty, default_shelf_life_days, units_per_patta, units_per_peti, supplier_id, last_sold_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          sku.sku_code,
          sku.name,
          sku.hinglish_aliases,
          sku.category,
          sku.base_unit,
          sku.selling_price,
          sku.cost_price,
          sku.gst_rate,
          sku.hsn_code,
          sku.reorder_point,
          sku.reorder_qty,
          sku.default_shelf_life_days,
          sku.units_per_patta,
          sku.units_per_peti,
          mappedSupId,
        ]
      );
      usedSkuIds.add(res.lastInsertRowid);
      skuMap.set(sku.id, res.lastInsertRowid);
      // Restore authentic relative last_sold_at (important for 30+ day dead stock SKUs)
      batchSql.push(
        `UPDATE skus SET last_sold_at = ${sqlVal(sku.last_sold_at)} WHERE id = ${sqlNum(res.lastInsertRowid)};`
      );
    }
  }

  // 3. Inventory Batches (only for showcase SKUs that currently have 0 batches)
  const batchSkuRows = await db.all<{ sku_id: number }>('SELECT DISTINCT sku_id FROM inventory_batches');
  const skusWithBatches = new Set(batchSkuRows.map((r) => Number(r.sku_id)));
  for (const b of SEED_BATCHES) {
    const mappedSkuId = skuMap.get(b.sku_id) ?? b.sku_id;
    if (skusWithBatches.has(mappedSkuId)) continue;
    batchSql.push(
      `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, received_at, expiry_date, source, notes) VALUES (${sqlNum(mappedSkuId)}, ${sqlStr(b.batch_code)}, ${sqlNum(b.qty_remaining)}, ${sqlNum(b.qty_initial)}, ${sqlNum(b.cost_price)}, ${sqlVal(b.received_at)}, ${sqlVal(b.expiry_date)}, ${sqlStr(b.source)}, ${sqlStr(b.notes)});`
    );
  }

  // 4. Customers
  const existingCustomers = await db.all<{ id: number; name: string }>('SELECT id, name FROM khata_customers');
  const usedCustIds = new Set(existingCustomers.map((r) => Number(r.id)));
  const custByName = new Map(existingCustomers.map((r) => [r.name.trim().toLowerCase(), Number(r.id)]));
  const custMap = new Map<number, number>();

  for (const cust of SEED_CUSTOMERS) {
    const foundId = custByName.get(cust.name.trim().toLowerCase());
    if (foundId) {
      custMap.set(cust.id, foundId);
      continue;
    }
    if (!usedCustIds.has(cust.id)) {
      usedCustIds.add(cust.id);
      custMap.set(cust.id, cust.id);
      batchSql.push(
        `INSERT INTO khata_customers (id, name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at) VALUES (${sqlNum(cust.id)}, ${sqlStr(cust.name)}, ${sqlStr(cust.aliases)}, ${sqlStr(cust.phone)}, ${sqlStr(cust.phone_country_code)}, ${sqlStr(cust.phone_number)}, ${sqlStr(cust.email)}, ${sqlStr(cust.address)}, ${sqlStr(cust.gstin)}, ${sqlNum(cust.khata_balance)}, ${sqlNum(cust.credit_limit)}, ${sqlVal(cust.last_transaction_at)});`
      );
    } else {
      const res = await db.run(
        `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [cust.name, cust.aliases, cust.phone, cust.phone_country_code, cust.phone_number, cust.email, cust.address, cust.gstin, cust.khata_balance, cust.credit_limit]
      );
      usedCustIds.add(res.lastInsertRowid);
      custMap.set(cust.id, res.lastInsertRowid);
      batchSql.push(
        `UPDATE khata_customers SET last_transaction_at = ${sqlVal(cust.last_transaction_at)} WHERE id = ${sqlNum(res.lastInsertRowid)};`
      );
    }
  }

  // 5. Transactions (only when fewer than 10 transactions exist)
  const txCountRow = await db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM transactions');
  if (Number(txCountRow?.cnt ?? 0) < 10) {
    for (const tx of SEED_TRANSACTIONS) {
      const mappedCustId = tx.customer_id !== null ? (custMap.get(tx.customer_id) ?? tx.customer_id) : null;
      const itemsJson = remapItemsJson(tx.items, skuMap);
      batchSql.push(
        `INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone, created_at) VALUES (${sqlStr(tx.tx_type)}, ${sqlNum(mappedCustId)}, ${sqlNum(tx.total_amount)}, ${sqlStr(tx.transcript)}, ${sqlStr(tx.summary)}, ${sqlStr(itemsJson)}, '[]', 0, ${sqlVal(tx.created_at)});`
      );
    }
  }

  // 6. CRM Deals (by title)
  const existingDeals = await db.all<{ title: string }>('SELECT title FROM crm_deals');
  const dealTitles = new Set(existingDeals.map((d) => d.title.trim().toLowerCase()));
  for (const deal of SEED_DEALS) {
    if (dealTitles.has(deal.title.trim().toLowerCase())) continue;
    const mappedCustId = deal.customer_id !== null ? (custMap.get(deal.customer_id) ?? deal.customer_id) : null;
    batchSql.push(
      `INSERT INTO crm_deals (title, customer_id, customer_name, stage, expected_revenue, probability, priority, expected_close_date, notes) VALUES (${sqlStr(deal.title)}, ${sqlNum(mappedCustId)}, ${sqlStr(deal.customer_name)}, ${sqlStr(deal.stage)}, ${sqlNum(deal.expected_revenue)}, ${sqlNum(deal.probability)}, ${sqlStr(deal.priority)}, ${sqlVal(deal.expected_close_date)}, ${sqlStr(deal.notes)});`
    );
  }

  // 7. Sales Orders (by order_number)
  const existingOrders = await db.all<{ id: number; order_number: string }>(
    'SELECT id, order_number FROM sales_orders'
  );
  const usedSoIds = new Set(existingOrders.map((r) => Number(r.id)));
  const soByNo = new Map(existingOrders.map((r) => [r.order_number.trim().toUpperCase(), Number(r.id)]));
  const soMap = new Map<number, number>();

  for (const so of SEED_SALES_ORDERS) {
    const foundId = soByNo.get(so.order_number.trim().toUpperCase());
    if (foundId) {
      soMap.set(so.id, foundId);
      continue;
    }
    const mappedCustId = so.customer_id !== null ? (custMap.get(so.customer_id) ?? so.customer_id) : null;
    const itemsJson = remapItemsJson(so.items, skuMap);
    if (!usedSoIds.has(so.id)) {
      usedSoIds.add(so.id);
      soMap.set(so.id, so.id);
      batchSql.push(
        `INSERT INTO sales_orders (id, order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes, created_at) VALUES (${sqlNum(so.id)}, ${sqlStr(so.order_number)}, ${sqlNum(mappedCustId)}, ${sqlStr(so.customer_name)}, ${sqlStr(so.status)}, ${sqlStr(itemsJson)}, ${sqlNum(so.subtotal)}, ${sqlNum(so.tax_amount)}, ${sqlNum(so.total_amount)}, ${sqlStr(so.notes)}, ${sqlVal(so.created_at)});`
      );
    } else {
      if (batchSql.length > 0) {
        await db.exec(batchSql.join('\n'));
        batchSql.length = 0;
      }
      const res = await db.run(
        `INSERT INTO sales_orders (order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [so.order_number, mappedCustId, so.customer_name, so.status, itemsJson, so.subtotal, so.tax_amount, so.total_amount, so.notes]
      );
      usedSoIds.add(res.lastInsertRowid);
      soMap.set(so.id, res.lastInsertRowid);
      batchSql.push(
        `UPDATE sales_orders SET created_at = ${sqlVal(so.created_at)} WHERE id = ${sqlNum(res.lastInsertRowid)};`
      );
    }
  }

  // 8. Invoices (by invoice_number)
  const existingInvoices = await db.all<{ invoice_number: string }>('SELECT invoice_number FROM invoices');
  const invNumbers = new Set(existingInvoices.map((i) => i.invoice_number.trim().toUpperCase()));
  for (const inv of SEED_INVOICES) {
    if (invNumbers.has(inv.invoice_number.trim().toUpperCase())) continue;
    const mappedSoId = inv.sales_order_id !== null ? (soMap.get(inv.sales_order_id) ?? inv.sales_order_id) : null;
    const mappedCustId = inv.customer_id !== null ? (custMap.get(inv.customer_id) ?? inv.customer_id) : null;
    const itemsJson = remapItemsJson(inv.items, skuMap);
    batchSql.push(
      `INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date, paid_at, created_at) VALUES (${sqlStr(inv.invoice_number)}, ${sqlNum(mappedSoId)}, ${sqlNum(mappedCustId)}, ${sqlStr(inv.customer_name)}, ${sqlStr(inv.status)}, ${sqlStr(itemsJson)}, ${sqlNum(inv.subtotal)}, ${sqlNum(inv.cgst_amount)}, ${sqlNum(inv.sgst_amount)}, ${sqlNum(inv.total_amount)}, ${sqlNum(inv.amount_paid)}, ${sqlVal(inv.due_date)}, ${inv.paid_at ? sqlVal(inv.paid_at) : 'NULL'}, ${sqlVal(inv.created_at)});`
    );
  }

  // 9. Stock Moves (by reference)
  const existingMoves = await db.all<{ reference: string }>('SELECT reference FROM stock_moves');
  const moveRefs = new Set(existingMoves.map((m) => m.reference.trim().toUpperCase()));
  for (const mv of SEED_STOCK_MOVES) {
    if (moveRefs.has(mv.reference.trim().toUpperCase())) continue;
    const mappedSkuId = skuMap.get(mv.sku_id) ?? mv.sku_id;
    batchSql.push(
      `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason, created_at) VALUES (${sqlStr(mv.reference)}, ${sqlStr(mv.move_type)}, ${sqlNum(mappedSkuId)}, ${sqlStr(mv.sku_name)}, ${sqlNum(mv.qty_delta)}, ${sqlStr(mv.location_from)}, ${sqlStr(mv.location_to)}, ${sqlStr(mv.reason)}, ${sqlVal(mv.created_at)});`
    );
  }

  // 10. Addons (only if empty)
  const [camCnt, empCnt, fridgeCnt] = await Promise.all([
    db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM cctv_cameras'),
    db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM employees'),
    db.get<{ cnt: number }>('SELECT COUNT(*) as cnt FROM fridges'),
  ]);

  if (Number(camCnt?.cnt ?? 0) === 0) {
    const sku1 = skuMap.get(1) ?? 1;
    const sku6 = skuMap.get(6) ?? 6;
    const sku12 = skuMap.get(12) ?? 12;
    const sku13 = skuMap.get(13) ?? 13;
    batchSql.push(
      `INSERT INTO cctv_cameras (id, name, location, stream_label, status) VALUES (1, 'Aisle cam', 'Snacks & dairy aisle', 'Demo replay · aisle', 'demo'), (2, 'Counter cam', 'Billing counter', 'Demo replay · counter', 'demo'), (3, 'Door cam', 'Shop entrance', 'Demo replay · door', 'demo');`,
      `INSERT INTO cctv_zones (id, camera_id, name, kind, sku_id, category, x, y, w, h) VALUES (1, 1, 'Biscuit shelf', 'shelf', ${sku13}, 'Snacks', 6, 14, 28, 34), (2, 1, 'Dairy chiller', 'shelf', ${sku1}, 'Dairy', 38, 12, 26, 38), (3, 1, 'Atta stack', 'shelf', ${sku6}, 'Staples', 68, 16, 26, 32), (4, 1, 'Maggi rack', 'shelf', ${sku12}, 'Snacks', 68, 54, 26, 28), (5, 2, 'Billing counter', 'counter', NULL, NULL, 18, 28, 64, 44), (6, 3, 'Exit door', 'door', NULL, NULL, 30, 22, 40, 56);`,
      `INSERT INTO cctv_events (camera_id, zone_id, track_label, event_type, dwell_seconds, sku_id, sku_name, created_at) VALUES (1, 1, 'Visitor A', 'dwell', 22, ${sku13}, 'Parle-G Gold Biscuits 100g', datetime('now', '-18 minutes')), (1, 2, 'Visitor B', 'dwell', 14, ${sku1}, 'Amul Taaza Toned Milk 500ml', datetime('now', '-12 minutes')), (1, 2, 'Visitor B', 'pickup', 14, ${sku1}, 'Amul Taaza Toned Milk 500ml', datetime('now', '-11 minutes')), (2, 5, 'Visitor B', 'counter', 8, ${sku1}, 'Amul Taaza Toned Milk 500ml', datetime('now', '-9 minutes')), (1, 3, 'Visitor C', 'dwell', 19, ${sku6}, 'Aashirvaad Shudh Chakki Atta 5kg', datetime('now', '-7 minutes')), (1, 4, 'Visitor D', 'dwell', 11, ${sku12}, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-4 minutes')), (1, 4, 'Visitor D', 'pickup', 11, ${sku12}, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-3 minutes')), (3, 6, 'Visitor D', 'exit', 0, ${sku12}, 'Maggi 2-Minute Masala Noodles 70g', datetime('now', '-2 minutes'));`,
      `INSERT INTO cctv_alerts (camera_id, zone_id, track_label, sku_id, sku_name, status, reason, transaction_id, created_at) VALUES (3, 6, 'Visitor D', ${sku12}, 'Maggi 2-Minute Masala Noodles 70g', 'open', 'Picked Maggi from the rack and left through the door with no matching counter bill.', NULL, datetime('now', '-2 minutes'));`
    );
  }

  if (Number(empCnt?.cnt ?? 0) === 0) {
    batchSql.push(
      `INSERT INTO employees (id, name, role) VALUES (1, 'Ramesh', 'Counter'), (2, 'Sunita', 'Billing'), (3, 'Imran', 'Stock');`,
      `INSERT INTO employee_logs (employee_id, action, created_at) VALUES (1, 'in', datetime('now', '-8 hours')), (1, 'out', datetime('now', '-3 hours')), (1, 'in', datetime('now', '-2 hours')), (2, 'in', datetime('now', '-7 hours')), (3, 'in', datetime('now', '-6 hours')), (3, 'out', datetime('now', '-40 minutes'));`
    );
  }

  if (Number(fridgeCnt?.cnt ?? 0) === 0) {
    batchSql.push(
      `INSERT INTO fridges (id, name, location, target_min, target_max, temperature_c, door_open, kind) VALUES (1, 'Dairy chiller', 'Aisle', 2, 6, 3.4, 0, 'chiller'), (2, 'Beverage cooler', 'Front', 2, 8, 9.6, 1, 'chiller'), (3, 'Deep freezer', 'Back store', -22, -14, -17.2, 0, 'deep_freezer');`
    );
  }

  batchSql.push(
    `INSERT INTO store_meta (key, value, updated_at) VALUES ('store_state', 'seeded', datetime('now')) ON CONFLICT(key) DO UPDATE SET value = 'seeded', updated_at = datetime('now');`
  );

  if (batchSql.length > 0) {
    await db.exec(batchSql.join('\n'));
  }

  const counts = await db.get<{
    skusCount: number;
    customersCount: number;
    suppliersCount: number;
    transactionsCount: number;
  }>(`SELECT
    (SELECT COUNT(*) FROM skus) AS skusCount,
    (SELECT COUNT(*) FROM khata_customers) AS customersCount,
    (SELECT COUNT(*) FROM suppliers) AS suppliersCount,
    (SELECT COUNT(*) FROM transactions) AS transactionsCount`);

  return {
    skusCount: Number(counts?.skusCount ?? 0),
    customersCount: Number(counts?.customersCount ?? 0),
    suppliersCount: Number(counts?.suppliersCount ?? 0),
    transactionsCount: Number(counts?.transactionsCount ?? 0),
  };
}
