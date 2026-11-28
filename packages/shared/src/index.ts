export type McpServerName = 'inventory_mcp' | 'billing_khata_mcp' | 'restock_mcp';

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  whatsapp_phone: string;
  category: string;
  lead_time_days: number;
  created_at: string;
}

export interface InventoryBatch {
  id: number;
  sku_id: number;
  batch_code: string;
  qty_remaining: number;
  qty_initial: number;
  cost_price: number;
  received_at: string;
  expiry_date: string;
  source: string;
  notes: string | null;
  days_to_expiry?: number;
}

export interface SkuRecord {
  id: number;
  sku_code: string;
  name: string;
  hinglish_aliases: string[];
  category: string;
  base_unit: string;
  selling_price: number;
  cost_price: number;
  reorder_point: number;
  reorder_qty: number;
  default_shelf_life_days: number;
  units_per_patta: number | null;
  units_per_peti: number | null;
  supplier_id: number;
  supplier_name?: string;
  last_sold_at: string | null;
  total_stock: number;
  is_low_stock: boolean;
  is_dead_stock: boolean;
  has_expiring_tomorrow: boolean;
  batches: InventoryBatch[];
}

export interface KhataCustomer {
  id: number;
  name: string;
  aliases: string[];
  phone: string;
  address: string;
  khata_balance: number;
  credit_limit: number;
  last_transaction_at: string | null;
}

export interface BatchDeduction {
  batch_id: number;
  batch_code: string;
  sku_id: number;
  qty_deducted: number;
  expiry_date: string;
  strategy: 'FEFO' | 'NEWEST_OVERRIDE';
}

export interface TransactionLineItem {
  sku_id: number;
  sku_name: string;
  raw_qty?: number;
  raw_unit?: string;
  qty: number;
  unit: string;
  unit_price: number;
  line_total: number;
  prefer_newest_batch?: boolean;
  batch_deductions?: BatchDeduction[];
}

export interface ConfidenceFlag {
  field: string;
  label: string;
  value: string;
  reason: string;
  severity: 'amber' | 'info';
  confidence: number;
}

export interface TransactionRecord {
  id: number;
  tx_type: 'sale_cash' | 'sale_upi' | 'sale_khata' | 'khata_payment' | 'bill_ingest';
  customer_id: number | null;
  customer_name?: string | null;
  total_amount: number;
  transcript: string | null;
  summary: string;
  items: TransactionLineItem[];
  confidence_flags: ConfidenceFlag[];
  undone: boolean;
  created_at: string;
}

export interface SqliteDiffEntry {
  table: string;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  rowKey: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

export interface McpTraceEvent {
  id: string;
  traceId: string;
  timestamp: string;
  server: McpServerName;
  tool: string;
  arguments: Record<string, unknown>;
  resultSummary: string;
  sqliteDiff: SqliteDiffEntry[];
  latencyMs: number;
  status: 'ok' | 'error';
  mode: 'live_ai' | 'zero_key_demo';
  transport: 'streamable_http' | 'worker_mcp_http';
}

export interface OcrBillLineItem {
  temp_id: string;
  raw_text: string;
  matched_sku_id: number | null;
  matched_sku_name: string;
  qty: number;
  unit: string;
  converted_base_qty: number;
  base_unit: string;
  unit_cost: number;
  line_total: number;
  expiry_date: string;
  expiry_source: 'printed' | 'default_shelf_life';
  amber_flags: string[];
  confidence: number;
}

export interface OcrBillParseResult {
  bill_id: string;
  supplier_id: number;
  supplier_name: string;
  invoice_no: string;
  invoice_date: string;
  source_mode: 'sarvam_extract' | 'zero_key_demo';
  items: OcrBillLineItem[];
  total_amount: number;
}

export interface MorningBriefingPayload {
  generated_at: string;
  greeting_hinglish: string;
  spoken_script: string;
  expiring_tomorrow: Array<{
    sku_id: number;
    sku_name: string;
    batch_code: string;
    qty_remaining: number;
    base_unit: string;
    expiry_date: string;
    value_at_risk: number;
  }>;
  low_stock: Array<{
    sku_id: number;
    sku_name: string;
    total_stock: number;
    reorder_point: number;
    base_unit: string;
    supplier_name: string;
  }>;
  dead_stock: Array<{
    sku_id: number;
    sku_name: string;
    total_stock: number;
    base_unit: string;
    days_since_last_sale: number;
    tied_up_capital: number;
  }>;
  total_khata_outstanding: number;
  audio_base64?: string | null;
  tts_provider: 'sarvam_bulbul_v4_flash' | 'browser_web_speech';
}

export interface RestockOrderGroup {
  supplier_id: number;
  supplier_name: string;
  contact_name: string;
  whatsapp_phone: string;
  items: Array<{
    sku_id: number;
    sku_name: string;
    current_stock: number;
    reorder_point: number;
    order_qty: number;
    base_unit: string;
    estimated_cost: number;
  }>;
  estimated_total: number;
  whatsapp_message: string;
  whatsapp_url: string;
}

export interface VoiceCommandResponse {
  traceId: string;
  mode: 'live_ai' | 'zero_key_demo';
  providerUsed: string;
  transcript: string;
  intent:
    | 'sale'
    | 'undo'
    | 'briefing'
    | 'restock'
    | 'khata_payment'
    | 'create_customer'
    | 'query'
    | 'chat'
    | 'unknown';
  headline: string;
  spokenReply: string;
  transaction?: TransactionRecord | null;
  createdCustomer?: KhataCustomer | null;
  confirmationCard?: {
    title: string;
    subtitle: string;
    totalAmount?: number;
    paymentMode?: string;
    customerName?: string | null;
    items?: TransactionLineItem[];
    confidenceFlags: ConfidenceFlag[];
    canUndo: boolean;
    transactionId?: number;
    selfCorrectionApplied?: string | null;
    fefoNote?: string | null;
  } | null;
  briefing?: MorningBriefingPayload | null;
  restockGroups?: RestockOrderGroup[] | null;
  queryData?: {
    kind: 'sku_lookup' | 'khata_lookup' | 'customer_history';
    skus?: SkuRecord[];
    customers?: KhataCustomer[];
    totalOutstanding?: number;
    customer?: KhataCustomer | null;
    transactions?: TransactionRecord[];
    invoices?: InvoiceRecord[];
    salesOrders?: SalesOrderRecord[];
  } | null;
  traces: McpTraceEvent[];
}

export interface RuntimeAiSettings {
  sarvamApiKey?: string;
  geminiApiKey?: string;
  groqApiKey?: string;
  openrouterApiKey?: string;
  geminiModel?: string;
  groqModel?: string;
  openrouterModel?: string;
  preferredProvider?: 'auto' | 'gemini' | 'groq' | 'openrouter';
}

export interface AiModeStatus {
  mode: 'live_ai' | 'zero_key_demo';
  hasSarvamKey: boolean;
  hasGeminiKey: boolean;
  hasGroqKey: boolean;
  hasOpenRouterKey: boolean;
  sttProvider: string;
  ttsProvider: string;
  ocrProvider: string;
  llmProvider: string;
}

export interface CrmDeal {
  id: number;
  title: string;
  customer_id: number | null;
  customer_name: string;
  stage: 'new' | 'qualified' | 'proposal' | 'won';
  expected_revenue: number;
  probability: number;
  priority: 'low' | 'medium' | 'high';
  expected_close_date: string | null;
  notes: string | null;
  created_at: string;
}

export interface SalesOrderLine {
  sku_id: number;
  sku_name: string;
  qty: number;
  unit: string;
  unit_price: number;
  line_total: number;
}

export interface SalesOrderRecord {
  id: number;
  order_number: string;
  customer_id: number | null;
  customer_name: string;
  status: 'quotation' | 'confirmed' | 'invoiced' | 'cancelled';
  items: SalesOrderLine[];
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  notes: string | null;
  created_at: string;
}

export interface InvoiceRecord {
  id: number;
  invoice_number: string;
  sales_order_id: number | null;
  customer_id: number | null;
  customer_name: string;
  status: 'draft' | 'posted' | 'paid' | 'overdue';
  items: SalesOrderLine[];
  subtotal: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  amount_paid: number;
  due_date: string;
  paid_at: string | null;
  created_at: string;
}

export interface StockMoveRecord {
  id: number;
  reference: string;
  move_type: 'receipt' | 'delivery' | 'adjustment' | 'scrap';
  sku_id: number;
  sku_name: string;
  qty_delta: number;
  location_from: string;
  location_to: string;
  reason: string | null;
  created_at: string;
}

export interface McpServerHealthNode {
  server: McpServerName;
  label: string;
  endpoint: string;
  transport: 'streamable_http' | 'worker_mcp_http';
  status: 'online' | 'offline';
  latencyMs: number;
  tools: string[];
  connectedWorkspaces: string[];
  error?: string;
}

export interface SystemTopologySnapshot {
  checkedAt: string;
  runtime: string;
  database: {
    dialect: 'sqlite' | 'd1';
    tables: Record<string, number>;
  };
  orchestrator: {
    status: 'online';
    aiMode: 'live_ai' | 'zero_key_demo';
    llmProvider: string;
    totalTracesRecorded: number;
  };
  mcpServers: McpServerHealthNode[];
}

// Colloquial Indian Kirana Unit Conversion Helper
export interface UnitConversionResult {
  baseQty: number;
  baseUnit: string;
  explanation: string;
  isColloquial: boolean;
  amberFlag?: string;
}

export function normalizeIndianUnit(
  rawQty: number,
  rawUnit: string | undefined,
  sku: {
    base_unit: string;
    units_per_patta: number | null;
    units_per_peti: number | null;
    name: string;
  }
): UnitConversionResult {
  const u = (rawUnit || '').trim().toLowerCase();
  const baseUnit = sku.base_unit.toLowerCase();

  if (!u || u === baseUnit || u === `${baseUnit}s` || u === 'piece' || u === 'pieces' || u === 'pc') {
    return {
      baseQty: roundQty(rawQty),
      baseUnit: sku.base_unit,
      explanation: `${rawQty} ${sku.base_unit}`,
      isColloquial: false,
    };
  }

  // Paav / Pao (250g = 0.25 kg)
  if (u === 'paav' || u === 'pao' || u === 'pav') {
    if (baseUnit === 'kg') {
      const converted = roundQty(rawQty * 0.25);
      return {
        baseQty: converted,
        baseUnit: 'kg',
        explanation: `${rawQty} paav → ${converted} kg (250g each)`,
        isColloquial: true,
      };
    }
    return {
      baseQty: roundQty(rawQty * 0.25),
      baseUnit: sku.base_unit,
      explanation: `${rawQty} paav → ${roundQty(rawQty * 0.25)} ${sku.base_unit}`,
      isColloquial: true,
      amberFlag: `Converted "paav" on non-kg SKU (${sku.name}) — verify quantity`,
    };
  }

  // Aadha kilo / half kg
  if (u === 'aadha kilo' || u === 'adha kilo' || u === 'half kg') {
    const converted = roundQty(rawQty * 0.5);
    return {
      baseQty: converted,
      baseUnit: 'kg',
      explanation: `${rawQty} aadha kilo → ${converted} kg`,
      isColloquial: true,
    };
  }

  // Grams -> kg
  if (u === 'g' || u === 'gm' || u === 'gram' || u === 'grams') {
    if (baseUnit === 'kg') {
      const converted = roundQty(rawQty / 1000);
      return {
        baseQty: converted,
        baseUnit: 'kg',
        explanation: `${rawQty}g → ${converted} kg`,
        isColloquial: false,
      };
    }
  }

  // Darjan / Dozen (12 pcs)
  if (u === 'darjan' || u === 'dozen' || u === 'doz' || u === 'darzan') {
    const converted = roundQty(rawQty * 12);
    return {
      baseQty: converted,
      baseUnit: sku.base_unit,
      explanation: `${rawQty} darjan → ${converted} ${sku.base_unit}`,
      isColloquial: true,
    };
  }

  // Patta (strip / sheet of sachets or packs)
  if (u === 'patta' || u === 'patte' || u === 'strip' || u === 'lada') {
    const mult = sku.units_per_patta ?? 10;
    const converted = roundQty(rawQty * mult);
    return {
      baseQty: converted,
      baseUnit: sku.base_unit,
      explanation: `${rawQty} patta × ${mult} → ${converted} ${sku.base_unit}`,
      isColloquial: true,
      amberFlag: sku.units_per_patta
        ? undefined
        : `Assumed 10 ${sku.base_unit}/patta for ${sku.name} — verify pack size`,
    };
  }

  // Peti / Crate / Box / Carton
  if (u === 'peti' || u === 'petti' || u === 'crate' || u === 'box' || u === 'carton' || u === 'tray') {
    const mult = sku.units_per_peti ?? 12;
    const converted = roundQty(rawQty * mult);
    return {
      baseQty: converted,
      baseUnit: sku.base_unit,
      explanation: `${rawQty} peti × ${mult} → ${converted} ${sku.base_unit}`,
      isColloquial: true,
      amberFlag: sku.units_per_peti
        ? undefined
        : `Assumed 12 ${sku.base_unit}/peti for ${sku.name} — verify carton count`,
    };
  }

  // Packet / Pouch / Thaili / Bottle / Loaf / Bag / Kg
  if (['packet', 'pkt', 'thaili', 'pouch', 'pack', 'bottle', 'botal', 'loaf', 'bag', 'jar', 'kg', 'kilo', 'liter', 'litre', 'l'].includes(u)) {
    return {
      baseQty: roundQty(rawQty),
      baseUnit: sku.base_unit,
      explanation: `${rawQty} ${u} → ${rawQty} ${sku.base_unit}`,
      isColloquial: false,
    };
  }

  return {
    baseQty: roundQty(rawQty),
    baseUnit: sku.base_unit,
    explanation: `${rawQty} ${u} → ${rawQty} ${sku.base_unit}`,
    isColloquial: false,
    amberFlag: `Unrecognized unit "${rawUnit}" defaulted to ${sku.base_unit}`,
  };
}

export function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function addDaysIso(days: number, fromDate = new Date()): string {
  const d = new Date(fromDate.getTime() + days * 86400000);
  return d.toISOString().slice(0, 10);
}

export interface CctvCamera {
  id: number;
  name: string;
  location: string;
  stream_label: string;
  status: string;
  created_at: string;
}

export interface CctvZone {
  id: number;
  camera_id: number;
  name: string;
  kind: 'shelf' | 'counter' | 'door' | string;
  sku_id: number | null;
  category: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CctvEvent {
  id: number;
  camera_id: number;
  zone_id: number | null;
  track_label: string;
  event_type: 'dwell' | 'pickup' | 'counter' | 'exit' | string;
  dwell_seconds: number;
  sku_id: number | null;
  sku_name: string | null;
  created_at: string;
}

export interface CctvAlert {
  id: number;
  camera_id: number;
  zone_id: number | null;
  track_label: string;
  sku_id: number | null;
  sku_name: string;
  status: 'open' | 'cleared' | 'dismissed' | string;
  reason: string;
  transaction_id: number | null;
  created_at: string;
  resolved_at: string | null;
}

export interface CctvInterest {
  sku_id: number;
  sku_name: string;
  category: string | null;
  dwell_seconds: number;
  looks: number;
}

export interface CctvSnapshot {
  mode: 'demo';
  note: string;
  cameras: CctvCamera[];
  zones: CctvZone[];
  events: CctvEvent[];
  alerts: CctvAlert[];
  interest: CctvInterest[];
  openAlertCount: number;
}

export const CATEGORY_SHELF_LIFE_DEFAULTS: Record<string, number> = {
  Dairy: 3,
  Bakery: 4,
  Eggs: 12,
  Staples: 180,
  Grains: 180,
  Snacks: 180,
  Beverages: 150,
  'Personal Care': 365,
  Household: 365,
  OTC: 365,
  Gourmet: 180,
};
