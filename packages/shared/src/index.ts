export type McpServerName = 'inventory_mcp' | 'billing_khata_mcp' | 'restock_mcp';

export type UiLanguage = 'en' | 'hi' | 'mr';

export function normalizeUiLanguage(raw?: string | null): UiLanguage {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'hi' || clean.startsWith('hi-') || clean.startsWith('hi_') || clean === 'hindi') {
    return 'hi';
  }
  if (clean === 'mr' || clean.startsWith('mr-') || clean.startsWith('mr_') || clean === 'marathi') {
    return 'mr';
  }
  return 'en';
}

export function detectDeviceUiLanguage(
  deviceLanguages?: readonly string[] | string | null
): UiLanguage {
  const list = Array.isArray(deviceLanguages)
    ? deviceLanguages
    : typeof deviceLanguages === 'string'
      ? [deviceLanguages]
      : [];
  for (const tag of list) {
    const clean = String(tag || '').trim().toLowerCase();
    if (!clean) continue;
    if (clean === 'hi' || clean.startsWith('hi-') || clean.startsWith('hi_')) return 'hi';
    if (clean === 'mr' || clean.startsWith('mr-') || clean.startsWith('mr_')) return 'mr';
    if (clean === 'en' || clean.startsWith('en-') || clean.startsWith('en_')) return 'en';
  }
  return 'en';
}

export function uiLanguageToBcp47(lang: UiLanguage): 'en-IN' | 'hi-IN' | 'mr-IN' {
  if (lang === 'hi') return 'hi-IN';
  if (lang === 'mr') return 'mr-IN';
  return 'en-IN';
}

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  whatsapp_phone: string;
  email?: string;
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
  gst_rate: number;
  hsn_code: string;
  barcode: string;
  fridge_id: number | null;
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
  phone_country_code?: string;
  phone_number?: string;
  email: string;
  address: string;
  gstin?: string;
  khata_balance: number;
  credit_limit: number;
  last_transaction_at: string | null;
  archived?: boolean;
  archived_at?: string | null;
  archive_exempt?: boolean;
}

export interface CountryCallingCode {
  code: string;
  label: string;
  country: string;
}

export const DEFAULT_PHONE_COUNTRY_CODE = '+91';

export const COUNTRY_CALLING_CODES: CountryCallingCode[] = [
  { code: '+91', label: 'India (+91)', country: 'IN' },
  { code: '+1', label: 'US / Canada (+1)', country: 'US' },
  { code: '+44', label: 'United Kingdom (+44)', country: 'GB' },
  { code: '+971', label: 'UAE (+971)', country: 'AE' },
  { code: '+65', label: 'Singapore (+65)', country: 'SG' },
  { code: '+61', label: 'Australia (+61)', country: 'AU' },
  { code: '+49', label: 'Germany (+49)', country: 'DE' },
  { code: '+81', label: 'Japan (+81)', country: 'JP' },
  { code: '+966', label: 'Saudi Arabia (+966)', country: 'SA' },
  { code: '+974', label: 'Qatar (+974)', country: 'QA' },
];

const KNOWN_CODES_BY_LENGTH = [...COUNTRY_CALLING_CODES]
  .map((c) => c.code)
  .sort((a, b) => b.length - a.length);

export function parsePhoneParts(
  rawPhone?: string | null,
  explicitCountryCode?: string | null,
  explicitLocalNumber?: string | null
): { countryCode: string; localNumber: string; formatted: string } {
  const cleanCode = (explicitCountryCode || '').trim();
  const cleanLocal = (explicitLocalNumber || '').replace(/\D/g, '');
  if (cleanCode && /^\+\d{1,4}$/.test(cleanCode) && cleanLocal) {
    return {
      countryCode: cleanCode,
      localNumber: cleanLocal,
      formatted: `${cleanCode}${cleanLocal}`,
    };
  }

  const raw = String(rawPhone || '').trim();
  if (!raw) {
    return {
      countryCode: cleanCode && /^\+\d{1,4}$/.test(cleanCode) ? cleanCode : DEFAULT_PHONE_COUNTRY_CODE,
      localNumber: '',
      formatted: '',
    };
  }

  const compact = raw.replace(/[\s\-()]/g, '');
  if (compact.startsWith('+')) {
    for (const code of KNOWN_CODES_BY_LENGTH) {
      if (compact.startsWith(code)) {
        const rest = compact.slice(code.length).replace(/\D/g, '');
        if (rest) {
          return { countryCode: code, localNumber: rest, formatted: `${code}${rest}` };
        }
      }
    }
    const generic = compact.match(/^(\+\d{1,3})(\d{10})$/);
    if (generic) {
      return {
        countryCode: generic[1],
        localNumber: generic[2],
        formatted: `${generic[1]}${generic[2]}`,
      };
    }
  }

  const digits = compact.replace(/\D/g, '');
  if (!digits) {
    return { countryCode: DEFAULT_PHONE_COUNTRY_CODE, localNumber: '', formatted: '' };
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const local = digits.slice(1);
    return {
      countryCode: DEFAULT_PHONE_COUNTRY_CODE,
      localNumber: local,
      formatted: `${DEFAULT_PHONE_COUNTRY_CODE}${local}`,
    };
  }
  if (digits.length > 10) {
    for (const code of KNOWN_CODES_BY_LENGTH) {
      const codeDigits = code.slice(1);
      if (digits.startsWith(codeDigits) && digits.length - codeDigits.length === 10) {
        const local = digits.slice(codeDigits.length);
        return { countryCode: code, localNumber: local, formatted: `${code}${local}` };
      }
    }
  }

  return {
    countryCode: cleanCode && /^\+\d{1,4}$/.test(cleanCode) ? cleanCode : DEFAULT_PHONE_COUNTRY_CODE,
    localNumber: digits,
    formatted: `${cleanCode && /^\+\d{1,4}$/.test(cleanCode) ? cleanCode : DEFAULT_PHONE_COUNTRY_CODE}${digits}`,
  };
}

export function validateStructuredPhone(
  countryCode: string,
  localNumber: string,
  options?: { required?: boolean }
):
  | { ok: true; countryCode: string; localNumber: string; phone: string }
  | { ok: false; error: string } {
  const code = String(countryCode || '').trim();
  const rawLocal = String(localNumber || '').trim();
  const digits = rawLocal.replace(/\D/g, '');

  if (!rawLocal && !digits) {
    if (options?.required) {
      return { ok: false, error: 'Phone number is required (10 digits).' };
    }
    return {
      ok: true,
      countryCode: /^\+\d{1,4}$/.test(code) ? code : DEFAULT_PHONE_COUNTRY_CODE,
      localNumber: '',
      phone: '',
    };
  }

  if (!/^\+\d{1,4}$/.test(code)) {
    return { ok: false, error: 'Select a valid country code (e.g. +91).' };
  }
  if (/\D/.test(rawLocal)) {
    return { ok: false, error: 'Phone number must contain digits only.' };
  }
  if (digits.length !== 10) {
    return { ok: false, error: 'Phone number must be exactly 10 digits.' };
  }
  return {
    ok: true,
    countryCode: code,
    localNumber: digits,
    phone: `${code}${digits}`,
  };
}

export function isValidEmailAddress(email?: string | null): boolean {
  const clean = String(email || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

/**
 * Parse a SQLite datetime string (`YYYY-MM-DD HH:MM:SS`) or ISO-8601 timestamp into UTC ms.
 */
export function parseSqliteTimestampMs(value?: string | null): number | null {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Returns true when the latest customer activity (or creation timestamp) is strictly
 * older than 3 calendar months before `nowMs`.
 */
export function isCustomerInactiveOver3Months(
  lastActivityAt?: string | null,
  createdAt?: string | null,
  nowMs: number = Date.now()
): boolean {
  const activityMs = parseSqliteTimestampMs(lastActivityAt) ?? parseSqliteTimestampMs(createdAt);
  if (activityMs === null) return false;
  const cutoff = new Date(nowMs);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 3);
  return activityMs < cutoff.getTime();
}

/**
 * Returns true when a customer has zero remaining debt (`khata_balance <= 0`),
 * is not already archived or manually exempted, and has been inactive for >3 months.
 */
export function isEligibleForCustomerAutoArchive(
  customer: {
    khata_balance: number;
    last_transaction_at?: string | null;
    created_at?: string | null;
    archived?: boolean | number;
    archive_exempt?: boolean | number;
  },
  nowMs: number = Date.now()
): boolean {
  if (Boolean(customer.archived) || Boolean(customer.archive_exempt)) return false;
  if (Number(customer.khata_balance || 0) > 0) return false;
  return isCustomerInactiveOver3Months(customer.last_transaction_at, customer.created_at, nowMs);
}

export interface ShopProfile {
  shopName: string;
  gstin: string;
  address: string;
  phone: string;
  email: string;
  stateName: string;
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
  hsn_code?: string;
  gst_rate?: number;
  taxable_value?: number;
  cgst_amount?: number;
  sgst_amount?: number;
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

export interface OcrProviderAttempt {
  provider: 'sarvam_ocr' | 'gemini_vision' | 'demo_parser';
  status: 'ok' | 'failed' | 'skipped';
  reason?: string;
  latencyMs: number;
}

export interface OcrBillLineItem {
  temp_id: string;
  raw_text: string;
  matched_sku_id: number | null;
  matched_sku_name: string;
  new_product_name?: string;
  selling_price?: number;
  category?: string;
  gst_rate?: number;
  hsn_code?: string;
  match_similarity?: number;
  suggested_sku_id?: number | null;
  suggested_sku_name?: string | null;
  suggested_similarity?: number;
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
  source_mode: 'gemini_vision' | 'sarvam_extract' | 'zero_key_demo';
  raw_text?: string;
  document_type?: 'supplier_bill' | 'product_label' | 'receipt' | 'customer_card' | 'general_note';
  assistant_suggestion?: string;
  ocr_engine?: string;
  ocr_provider_used?: 'sarvam_ocr' | 'gemini_vision' | 'demo_parser';
  ocr_fallback_used?: boolean;
  ocr_fallback_reason?: string;
  ocr_attempts?: OcrProviderAttempt[];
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
  supplier_email?: string;
  is_manual?: boolean;
  notes?: string;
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

export interface ModelAttemptTrace {
  provider: string;
  model: string;
  keySlot?: string;
  status: 'ok' | 'failed';
  reason?: string;
  latencyMs: number;
}

export interface ModelTelemetry {
  providerUsed: string;
  modelUsed: string;
  keySlot?: string;
  didFailover: boolean;
  failoverSummary?: string | null;
  attempts: ModelAttemptTrace[];
}

export interface VoiceCommandResponse {
  traceId: string;
  mode: 'live_ai' | 'zero_key_demo';
  providerUsed: string;
  modelTelemetry?: ModelTelemetry;
  transcript: string;
  intent:
    | 'sale'
    | 'undo'
    | 'briefing'
    | 'restock'
    | 'khata_payment'
    | 'create_customer'
    | 'add_stock'
    | 'create_supplier'
    | 'create_invoice'
    | 'fridge_watch'
    | 'staff_log'
    | 'cctv_floor'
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
  sarvamApiKeys?: string[];
  geminiApiKeys?: string[];
  groqApiKeys?: string[];
  openrouterApiKeys?: string[];
  geminiModel?: string;
  groqModel?: string;
  openrouterModel?: string;
  preferredProvider?: 'auto' | 'gemini' | 'groq' | 'openrouter' | 'sarvam';
  hideKeySettings?: boolean;
  adminResetPin?: string;
}

export interface AiModeStatus {
  mode: 'live_ai' | 'zero_key_demo';
  hasSarvamKey: boolean;
  hasGeminiKey: boolean;
  hasGroqKey: boolean;
  hasOpenRouterKey: boolean;
  keyPoolCounts?: {
    gemini: number;
    openrouter: number;
    groq: number;
    sarvam: number;
  };
  managedByServer?: boolean;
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
  hsn_code?: string;
  gst_rate?: number;
  taxable_value?: number;
  cgst_amount?: number;
  sgst_amount?: number;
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
  move_type: 'receipt' | 'delivery' | 'adjustment' | 'scrap' | 'sale';
  sku_id: number;
  sku_name: string;
  qty_delta: number;
  location_from: string;
  location_to: string;
  reason: string | null;
  created_at: string;
}

export interface McpToolDetail {
  name: string;
  description: string;
  sampleArgs: Record<string, unknown>;
}

export interface McpServerHealthNode {
  server: McpServerName;
  label: string;
  endpoint: string;
  transport: 'streamable_http' | 'worker_mcp_http';
  status: 'online' | 'offline';
  latencyMs: number;
  tools: string[];
  toolDetails?: McpToolDetail[];
  connectedWorkspaces: string[];
  error?: string;
}

export type McpServerHealth = McpServerHealthNode;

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

/** Stable 13-digit demo barcode for a product until a scanned code is saved. */
export function defaultSkuBarcode(skuId: number): string {
  return `89010000${String(Math.max(0, Math.trunc(skuId))).padStart(5, '0')}`;
}

/** Dairy, beverages, aerated drinks, milk/paneer, and frozen snacks only. */
export function isColdChainProduct(category: string, name: string): boolean {
  const cat = category.trim().toLowerCase();
  const label = name.toLowerCase();
  if (
    cat === 'dairy' ||
    cat === 'beverages' ||
    cat === 'aerated drinks' ||
    cat === 'milk products' ||
    cat.includes('milk') ||
    cat.includes('paneer')
  ) {
    return true;
  }
  if (/\b(milk|doodh|dudh|paneer|chhena)\b/i.test(label) && cat !== 'snacks') return true;
  return cat === 'snacks' && /\b(frozen|ice\s*cream|kulfi|nugget)\b/i.test(label);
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
  'Fresh Milk & Paneer': 2,
  Bakery: 4,
  Eggs: 12,
  Staples: 180,
  Grains: 180,
  'Edible Oils': 240,
  Spices: 270,
  Snacks: 180,
  Confectionery: 180,
  Beverages: 150,
  'Aerated Drinks': 150,
  'Personal Care': 365,
  Household: 365,
  OTC: 365,
  Gourmet: 180,
  Stationery: 730,
};

export interface GstCategoryRule {
  category: string;
  gst_rate: number;
  hsn_code: string;
  slab_label: string;
  note: string;
  source: string;
}

/**
 * Authoritative India GST 2.0 category rate table (56th GST Council Reforms, effective Sept 22, 2025 / CBIC 2026).
 * Retail MRP in India is always inclusive of GST; tax is extracted from MRP rather than added on top.
 */
export const INDIA_GST_CATEGORY_RULES: Record<string, GstCategoryRule> = {
  'Fresh Milk & Paneer': {
    category: 'Fresh Milk & Paneer',
    gst_rate: 0,
    hsn_code: '0401',
    slab_label: '0% (Exempt / Nil)',
    note: 'Fresh/pasteurized/UHT milk & pre-packaged paneer are GST-exempt (56th GST Council).',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Dairy: {
    category: 'Dairy',
    gst_rate: 5,
    hsn_code: '0405',
    slab_label: '5% (Merit)',
    note: 'Packaged butter, ghee, curd & dairy derivatives (milk/paneer auto-exempt at 0%).',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Bakery: {
    category: 'Bakery',
    gst_rate: 0,
    hsn_code: '1905',
    slab_label: '0% (Plain Bread)',
    note: 'Plain bread, roti & paratha are 0% Nil; cakes/biscuits/rusk taxed at 5%.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Eggs: {
    category: 'Eggs',
    gst_rate: 0,
    hsn_code: '0407',
    slab_label: '0% (Exempt / Nil)',
    note: 'Fresh farm eggs are exempt from GST.',
    source: 'CBIC / GST Council',
  },
  Staples: {
    category: 'Staples',
    gst_rate: 5,
    hsn_code: '1006',
    slab_label: '5% (Merit)',
    note: 'Pre-packaged rice, atta, pulses, sugar, salt & cooking essentials up to 25 kg.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Grains: {
    category: 'Grains',
    gst_rate: 5,
    hsn_code: '1001',
    slab_label: '5% (Merit)',
    note: 'Pre-packaged & labelled grains/cereals up to 25 kg.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  'Edible Oils': {
    category: 'Edible Oils',
    gst_rate: 5,
    hsn_code: '1507',
    slab_label: '5% (Merit)',
    note: 'Refined, mustard, sunflower & groundnut edible cooking oils.',
    source: 'CBIC / GST Council',
  },
  Spices: {
    category: 'Spices',
    gst_rate: 5,
    hsn_code: '0910',
    slab_label: '5% (Merit)',
    note: 'Packaged spices, turmeric, chilli & blended masalas.',
    source: 'CBIC / GST Council',
  },
  Snacks: {
    category: 'Snacks',
    gst_rate: 5,
    hsn_code: '1902',
    slab_label: '5% (Merit)',
    note: 'Instant noodles, namkeen, bhujia & biscuits reduced to 5% under GST 2.0.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Confectionery: {
    category: 'Confectionery',
    gst_rate: 5,
    hsn_code: '1806',
    slab_label: '5% (Merit)',
    note: 'Chocolates & sugar confectionery reduced to 5% under GST 2.0.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  'Personal Care': {
    category: 'Personal Care',
    gst_rate: 5,
    hsn_code: '3305',
    slab_label: '5% (Merit)',
    note: 'Toilet soap bars, shampoos, hair oil & toothpaste reduced from 18% to 5% (GST 2.0).',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  OTC: {
    category: 'OTC',
    gst_rate: 5,
    hsn_code: '3004',
    slab_label: '5% (Merit)',
    note: 'Essential over-the-counter medicines & healthcare formulations.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Gourmet: {
    category: 'Gourmet',
    gst_rate: 5,
    hsn_code: '2106',
    slab_label: '5% (Merit)',
    note: 'Specialty packaged food preparations.',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Beverages: {
    category: 'Beverages',
    gst_rate: 18,
    hsn_code: '2202',
    slab_label: '18% (Standard)',
    note: 'Packaged coffee, health drinks & beverages (aerated/carbonated sodas attract 40%).',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  'Aerated Drinks': {
    category: 'Aerated Drinks',
    gst_rate: 40,
    hsn_code: '2202',
    slab_label: '40% (De-merit)',
    note: 'Carbonated/caffeinated soft drinks & aerated sodas (GST 2.0 de-merit slab).',
    source: 'CBIC / 56th GST Council (GST 2.0)',
  },
  Household: {
    category: 'Household',
    gst_rate: 18,
    hsn_code: '3402',
    slab_label: '18% (Standard)',
    note: 'Detergents, dishwash liquids & household cleaning chemicals.',
    source: 'CBIC / GST Council',
  },
  Stationery: {
    category: 'Stationery',
    gst_rate: 18,
    hsn_code: '4820',
    slab_label: '18% (Standard)',
    note: 'General retail stationery & office supplies.',
    source: 'CBIC / GST Council',
  },
};

export function resolveGstForProduct(category: string, productName = ''): GstCategoryRule {
  const name = productName.toLowerCase();
  const cat = (category || '').trim();

  // Smart item-level CBIC refinements within broad categories
  if (cat === 'Dairy') {
    if (/\b(milk|doodh|dudh|paneer|chhena)\b/i.test(name)) {
      return {
        ...INDIA_GST_CATEGORY_RULES['Fresh Milk & Paneer'],
        hsn_code: /\b(paneer|chhena)\b/i.test(name) ? '0406' : '0401',
      };
    }
  }
  if (cat === 'Bakery' && /\b(biscuits?|cakes?|pastr(?:y|ies)|rusks?|cookies?|toasts?|wafers?|parle)\b/i.test(name)) {
    return {
      category: 'Bakery',
      gst_rate: 5,
      hsn_code: '1905',
      slab_label: '5% (Biscuits/Cakes)',
      note: 'Biscuits, cakes, pastries & rusks are taxed at 5% under GST 2.0.',
      source: 'CBIC / 56th GST Council (GST 2.0)',
    };
  }
  if (cat === 'Beverages' && /\b(cola|coke|pepsi|sprite|thums|fanta|limca|soda|aerated|red\s*bull|sting|energy)\b/i.test(name)) {
    return INDIA_GST_CATEGORY_RULES['Aerated Drinks'];
  }
  if (cat === 'Beverages' && /\b(tea|chai|tata\s*tea|red\s*label|taj\s*mahal)\b/i.test(name)) {
    return {
      category: 'Beverages',
      gst_rate: 5,
      hsn_code: '0902',
      slab_label: '5% (Tea)',
      note: 'Packaged tea leaves are taxed at 5% merit rate.',
      source: 'CBIC / GST Council',
    };
  }

  return (
    INDIA_GST_CATEGORY_RULES[cat] ?? {
      category: cat || 'General',
      gst_rate: 18,
      hsn_code: '9999',
      slab_label: '18% (Standard)',
      note: 'Default standard GST rate when category is not specifically exempt.',
      source: 'CBIC / GST Council',
    }
  );
}

export interface InclusiveGstBreakdown {
  grossMrpTotal: number;
  gstRate: number;
  taxableValue: number;
  totalGst: number;
  cgstAmount: number;
  sgstAmount: number;
}

/**
 * Extracts CGST + SGST from an Indian retail MRP-inclusive line total.
 * Guarantees taxableValue + cgstAmount + sgstAmount === grossMrpTotal exactly.
 */
export function extractInclusiveGst(
  grossMrpTotal: number,
  gstRate: number
): InclusiveGstBreakdown {
  const gross = roundMoney(Math.max(0, Number(grossMrpTotal) || 0));
  const rate = Math.max(0, Number(gstRate) || 0);
  if (rate <= 0 || gross <= 0) {
    return {
      grossMrpTotal: gross,
      gstRate: 0,
      taxableValue: gross,
      totalGst: 0,
      cgstAmount: 0,
      sgstAmount: 0,
    };
  }
  const taxableValue = roundMoney(gross / (1 + rate / 100));
  const totalGst = roundMoney(gross - taxableValue);
  const cgstAmount = roundMoney(totalGst / 2);
  const sgstAmount = roundMoney(totalGst - cgstAmount);
  return {
    grossMrpTotal: gross,
    gstRate: rate,
    taxableValue,
    totalGst,
    cgstAmount,
    sgstAmount,
  };
}

export function amountToIndianWords(amount: number): string {
  const ones = [
    '',
    'One',
    'Two',
    'Three',
    'Four',
    'Five',
    'Six',
    'Seven',
    'Eight',
    'Nine',
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigit = (n: number): string => {
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ' ' + ones[n % 10] : ''}`;
  };

  const intPart = Math.floor(Math.abs(amount));
  const paise = Math.round((Math.abs(amount) - intPart) * 100);
  if (intPart === 0 && paise === 0) return 'Rupees Zero Only';

  const parts: string[] = [];
  const crore = Math.floor(intPart / 10000000);
  const lakh = Math.floor((intPart % 10000000) / 100000);
  const thousand = Math.floor((intPart % 100000) / 1000);
  const hundred = Math.floor((intPart % 1000) / 100);
  const rest = intPart % 100;

  if (crore) parts.push(`${twoDigit(crore)} Crore`);
  if (lakh) parts.push(`${twoDigit(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigit(thousand)} Thousand`);
  if (hundred) parts.push(`${ones[hundred]} Hundred`);
  if (rest) parts.push(twoDigit(rest));

  const rupeeText = parts.length ? `Rupees ${parts.join(' ')}` : 'Rupees Zero';
  return paise > 0 ? `${rupeeText} and ${twoDigit(paise)} Paise Only` : `${rupeeText} Only`;
}

export const SKU_AUTO_MATCH_THRESHOLD = 0.98;

export const PRODUCT_CATEGORIES: string[] = Object.keys(INDIA_GST_CATEGORY_RULES);

function normalizeProductMatchText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/(\d+)\s+(ml|l|ltr|g|gm|kg|pcs|pc|pack|pkt|pouch)\b/gi, '$1$2')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function computeProductNameSimilarity(rawA: string, rawB: string): number {
  const a = normalizeProductMatchText(rawA);
  const b = normalizeProductMatchText(rawB);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const maxLen = Math.max(a.length, b.length);
  const directSim = Math.max(0, 1 - levenshteinDistance(a, b) / maxLen);

  const tokensA = a.split(' ').filter(Boolean);
  const tokensB = b.split(' ').filter(Boolean);
  const sortedA = [...tokensA].sort().join(' ');
  const sortedB = [...tokensB].sort().join(' ');
  const sortedSim =
    sortedA === sortedB
      ? 0.99
      : Math.max(
          0,
          (1 - levenshteinDistance(sortedA, sortedB) / Math.max(sortedA.length, sortedB.length)) * 0.98
        );

  return Math.round(Math.max(directSim, sortedSim) * 10000) / 10000;
}

export interface ProductCatalogMatchResult {
  autoMatchedSku: SkuRecord | null;
  matchSimilarity: number;
  suggestedSku: SkuRecord | null;
  suggestedSimilarity: number;
  needsReview: boolean;
}

export function matchProductAgainstCatalog(
  query: string,
  skus: SkuRecord[],
  threshold = SKU_AUTO_MATCH_THRESHOLD
): ProductCatalogMatchResult {
  const normalizedQuery = normalizeProductMatchText(query);
  if (!normalizedQuery || skus.length === 0) {
    return {
      autoMatchedSku: null,
      matchSimilarity: 0,
      suggestedSku: null,
      suggestedSimilarity: 0,
      needsReview: true,
    };
  }

  const queryTokens = normalizedQuery.split(' ').filter((t) => t.length >= 2);
  let bestStrict: { sku: SkuRecord; score: number } | null = null;
  let bestSuggestion: { sku: SkuRecord; score: number } | null = null;

  for (const sku of skus) {
    const candidates = [sku.name, sku.sku_code, ...(sku.hinglish_aliases ?? [])].filter(Boolean);
    let strictScore = 0;
    for (const candidate of candidates) {
      const sim = computeProductNameSimilarity(normalizedQuery, candidate);
      if (sim > strictScore) strictScore = sim;
    }

    if (!bestStrict || strictScore > bestStrict.score) {
      bestStrict = { sku, score: strictScore };
    }

    // Compute suggestion score (including token overlap capped at 0.96 so partial hits never auto-link at >=98%)
    let suggestionScore = strictScore;
    if (queryTokens.length > 0 && suggestionScore < threshold) {
      const targetText = normalizeProductMatchText(
        `${sku.name} ${(sku.hinglish_aliases ?? []).join(' ')}`
      );
      let tokenHits = 0;
      for (const tok of queryTokens) {
        if (targetText.includes(tok)) tokenHits += 1;
      }
      const overlap = tokenHits / queryTokens.length;
      const blended = Math.min(0.96, Math.round((strictScore * 0.55 + overlap * 0.45) * 10000) / 10000);
      if (blended > suggestionScore) suggestionScore = blended;
    }

    if (!bestSuggestion || suggestionScore > bestSuggestion.score) {
      bestSuggestion = { sku, score: suggestionScore };
    }
  }

  if (bestStrict && bestStrict.score >= threshold) {
    return {
      autoMatchedSku: bestStrict.sku,
      matchSimilarity: bestStrict.score,
      suggestedSku: null,
      suggestedSimilarity: 0,
      needsReview: false,
    };
  }

  const suggested = bestSuggestion && bestSuggestion.score >= 0.35 ? bestSuggestion : null;
  return {
    autoMatchedSku: null,
    matchSimilarity: bestStrict?.score ?? 0,
    suggestedSku: suggested?.sku ?? null,
    suggestedSimilarity: suggested?.score ?? 0,
    needsReview: true,
  };
}
