import type {
  AiModeStatus,
  CrmDeal,
  InvoiceRecord,
  KhataCustomer,
  McpServerName,
  McpTraceEvent,
  MorningBriefingPayload,
  OcrBillParseResult,
  RestockOrderGroup,
  RuntimeAiSettings,
  SalesOrderRecord,
  ShopProfile,
  SkuRecord,
  StockMoveRecord,
  Supplier,
  CctvSnapshot,
  SystemTopologySnapshot,
  TransactionRecord,
  VoiceCommandResponse,
} from '@torus/shared';

import { uiLanguageToBcp47 } from '@torus/shared';
import { loadMcpUiLang } from '@/lib/mcp-trace-i18n';
import { loadLocalUserName } from '@/lib/user-prefs';

export interface SampleBillMeta {
  id: string;
  title: string;
  supplier_name: string;
  invoice_no: string;
  image_url: string;
  description: string;
}

export interface DashboardData {
  ai: AiModeStatus;
  adminPinConfigured?: boolean;
  storeState?: 'seeded' | 'wiped';
  shopProfile?: ShopProfile;
  skus: SkuRecord[];
  customers: KhataCustomer[];
  totalKhataOutstanding: number;
  transactions: TransactionRecord[];
  suppliers: Supplier[];
  deals: CrmDeal[];
  salesOrders: SalesOrderRecord[];
  invoices: InvoiceRecord[];
  stockMoves: StockMoveRecord[];
  sampleBills: SampleBillMeta[];
  traces: McpTraceEvent[];
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';
const STORAGE_KEY = 'torus_kirana_ai_keys_v1';

export function loadStoredKeys(): RuntimeAiSettings {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RuntimeAiSettings) : {};
  } catch {
    return {};
  }
}

export function saveStoredKeys(keys: RuntimeAiSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Ignore storage quota errors
  }
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const keys = loadStoredKeys();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...extra,
  };
  if (keys.sarvamApiKey) headers['x-sarvam-key'] = keys.sarvamApiKey;
  if (keys.geminiApiKey) headers['x-gemini-key'] = keys.geminiApiKey;
  if (keys.groqApiKey) headers['x-groq-key'] = keys.groqApiKey;
  if (keys.openrouterApiKey) headers['x-openrouter-key'] = keys.openrouterApiKey;
  if (keys.geminiModel) headers['x-gemini-model'] = keys.geminiModel;
  if (keys.groqModel) headers['x-groq-model'] = keys.groqModel;
  if (keys.openrouterModel) headers['x-openrouter-model'] = keys.openrouterModel;
  headers['x-preferred-provider'] = 'sarvam';
  const userName = loadLocalUserName();
  if (userName) headers['x-user-name'] = encodeURIComponent(userName);
  headers['x-ui-lang'] = loadMcpUiLang();
  return headers;
}

async function apiFetch<T>(path: string, init?: RequestInit, timeoutMs = 25_000): Promise<T> {
  let res: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: init?.signal ?? controller.signal,
      headers: buildHeaders((init?.headers as Record<string, string>) || {}),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Request timed out — upstream AI provider took too long. Try again or switch model.');
    }
    throw new Error('Cannot connect to Torus API server. Run "npm run dev" from the project root.');
  } finally {
    clearTimeout(timeout);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      throw new Error(errJson.error || errJson.message || `Request failed (HTTP ${res.status})`);
    }
    if (contentType.includes('text/html') && res.status === 404) {
      throw new Error(
        'Backend API server is not running. Start the full stack with "npm run dev" from the repo root.'
      );
    }
    const text = await res.text().catch(() => res.statusText);
    if (text.includes('<!DOCTYPE html>') || text.includes('<html')) {
      throw new Error(`API proxy error (HTTP ${res.status}). Check that the API server is running.`);
    }
    throw new Error(text.slice(0, 220) || `HTTP ${res.status}`);
  }

  if (!contentType.includes('application/json')) {
    throw new Error('Unexpected response from API server. Make sure backend is running on port 3000.');
  }
  return (await res.json()) as T;
}

export function fetchDashboard(): Promise<DashboardData> {
  return apiFetch<DashboardData>('/api/dashboard', { method: 'GET' });
}

export function runVoiceCommand(payload: {
  transcript?: string;
  audioBase64?: string;
  mimeType?: string;
}): Promise<VoiceCommandResponse> {
  return apiFetch<VoiceCommandResponse>(
    '/api/voice/command',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    90_000
  );
}

export function undoTransaction(transactionId?: number): Promise<{ ok: boolean; summary: string }> {
  return apiFetch('/api/transactions/undo', {
    method: 'POST',
    body: JSON.stringify(transactionId ? { transactionId } : {}),
  });
}

export function fetchMorningBriefing(): Promise<{
  briefing: MorningBriefingPayload;
  traces: McpTraceEvent[];
}> {
  return apiFetch('/api/briefing/morning', { method: 'POST', body: '{}' });
}

export function runBillOcr(payload: {
  sampleId?: string;
  imageBase64?: string;
  mimeType?: string;
  filename?: string;
}): Promise<{ parsed: OcrBillParseResult; trace: McpTraceEvent }> {
  return apiFetch('/api/bill/ocr', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface CommittedBatchInfo {
  id: number;
  sku_id: number;
  sku_name: string;
  batch_code: string;
  qty_remaining: number;
  cost_price: number;
  expiry_date: string;
}

export function commitBillBatches(payload: {
  supplier_id: number;
  invoice_no: string;
  items: Array<{
    sku_id?: number;
    create_if_missing?: boolean;
    sku_name?: string;
    category?: string;
    base_unit?: string;
    selling_price?: number;
    qty: number;
    unit_cost: number;
    expiry_date?: string;
    notes?: string;
  }>;
}): Promise<{
  ok: boolean;
  summary: string;
  data?: {
    invoice_no?: string;
    batches?: CommittedBatchInfo[];
    inserted_batches?: CommittedBatchInfo[];
    total_cost?: number;
  };
}> {
  return apiFetch('/api/bill/commit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateRestockOrders(shopName?: string): Promise<{
  ok: boolean;
  groups: RestockOrderGroup[];
  summary: string;
}> {
  return apiFetch('/api/restock/generate', {
    method: 'POST',
    body: JSON.stringify(shopName ? { shop_name: shopName } : {}),
  });
}

export function createManualRestockOrder(payload: {
  supplier_id: number;
  items: Array<{ sku_id: number; order_qty: number }>;
  notes?: string;
  shop_name?: string;
}): Promise<{
  ok: boolean;
  group: RestockOrderGroup;
  summary: string;
}> {
  return apiFetch('/api/restock/manual', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';

export function recordKhataPayment(payload: {
  customer_name: string;
  amount: number;
  note?: string;
  payment_method?: PaymentMethod;
}): Promise<{ ok: boolean; summary: string }> {
  return apiFetch('/api/crm/payment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createKhataCustomer(payload: {
  name: string;
  phone?: string;
  phone_country_code?: string;
  phone_number?: string;
  email?: string;
  address: string;
  gstin?: string;
  credit_limit: number;
}): Promise<{ ok: boolean; customer: KhataCustomer }> {
  return apiFetch('/api/crm/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateKhataCustomer(
  id: number,
  payload: {
    name?: string;
    phone?: string;
    phone_country_code?: string;
    phone_number?: string;
    email?: string;
    address?: string;
    gstin?: string;
    credit_limit?: number;
    archived?: boolean;
  }
): Promise<{ ok: boolean; customer: KhataCustomer; summary: string }> {
  return apiFetch(`/api/crm/customers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function archiveInactiveCustomers(): Promise<{
  ok: boolean;
  archivedCount: number;
  archivedIds: number[];
  summary: string;
}> {
  return apiFetch('/api/crm/customers/archive-inactive', {
    method: 'POST',
    body: '{}',
  });
}

export function deleteKhataCustomer(
  id: number
): Promise<{ ok: boolean; deleted: boolean; summary: string }> {
  return apiFetch(`/api/crm/customers/${id}`, {
    method: 'DELETE',
  });
}

export function createProductSku(payload: {
  name: string;
  sku_code?: string;
  category: string;
  base_unit: string;
  selling_price: number;
  cost_price: number;
  gst_rate?: number;
  hsn_code?: string;
  reorder_point: number;
  opening_qty: number;
  shelf_life_days: number;
  supplier_id: number;
}): Promise<{
  ok: boolean;
  sku_id: number;
  sku_code: string;
  name: string;
  gst_rate: number;
  hsn_code: string;
}> {
  return apiFetch('/api/inventory/skus', { method: 'POST', body: JSON.stringify(payload) });
}

export function adjustInventoryStock(payload: {
  sku_id: number;
  qty_delta: number;
  move_type: 'adjustment' | 'scrap' | 'receipt';
  reason: string;
  expiry_date?: string;
}): Promise<{ ok: boolean; reference: string; summary: string }> {
  return apiFetch('/api/inventory/adjust', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateProductSku(
  id: number,
  payload: {
    name?: string;
    category?: string;
    base_unit?: string;
    selling_price?: number;
    cost_price?: number;
    gst_rate?: number;
    hsn_code?: string;
    reorder_point?: number;
    supplier_id?: number;
  }
): Promise<{ ok: boolean; sku?: SkuRecord; summary?: string }> {
  return apiFetch(`/api/inventory/skus/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateInventoryBatch(
  id: number,
  payload: {
    qty_remaining?: number;
    expiry_date?: string;
    cost_price?: number;
    notes?: string;
  }
): Promise<{ ok: boolean; batch?: CommittedBatchInfo; summary?: string }> {
  return apiFetch(`/api/inventory/batches/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function createSupplier(payload: {
  name: string;
  contact_name?: string;
  whatsapp_phone?: string;
  email?: string;
  category?: string;
  lead_time_days?: number;
}): Promise<{ ok: boolean; supplier: Supplier; already_existed?: boolean }> {
  return apiFetch('/api/suppliers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSupplier(
  id: number,
  payload: {
    name?: string;
    contact_name?: string;
    whatsapp_phone?: string;
    email?: string;
    category?: string;
    lead_time_days?: number;
  }
): Promise<{ ok: boolean; supplier: Supplier }> {
  return apiFetch(`/api/suppliers/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteSupplier(id: number): Promise<{ ok: boolean }> {
  return apiFetch(`/api/suppliers/${id}`, { method: 'DELETE' });
}

export function createCrmDeal(payload: {
  title: string;
  customer_name: string;
  customer_id?: number | null;
  stage: CrmDeal['stage'];
  expected_revenue: number;
  priority: 'low' | 'medium' | 'high';
  notes?: string;
}): Promise<{ ok: boolean; id: number }> {
  return apiFetch('/api/crm/deals', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateCrmDealStage(
  id: number,
  stage: CrmDeal['stage']
): Promise<{ ok: boolean; id: number; stage: string }> {
  return apiFetch(`/api/crm/deals/${id}`, { method: 'PATCH', body: JSON.stringify({ stage }) });
}

export function createSalesOrder(payload: {
  customer_id?: number | null;
  customer_name: string;
  items: Array<{ sku_id: number; qty: number }>;
  notes?: string;
}): Promise<{ ok: boolean; id: number; order_number: string; total_amount: number }> {
  return apiFetch('/api/sales/orders', { method: 'POST', body: JSON.stringify(payload) });
}

export function confirmSalesOrder(id: number): Promise<{ ok: boolean; summary: string }> {
  return apiFetch(`/api/sales/orders/${id}/confirm`, { method: 'POST', body: '{}' });
}

export function invoiceSalesOrder(
  id: number
): Promise<{ ok: boolean; id: number; invoice_number: string; summary: string }> {
  return apiFetch(`/api/sales/orders/${id}/invoice`, { method: 'POST', body: '{}' });
}

export function createDirectInvoice(payload: {
  customer_id?: number | null;
  customer_name: string;
  items: Array<{ sku_id: number; qty: number }>;
  due_days?: number;
}): Promise<{
  ok: boolean;
  id: number;
  invoice_number: string;
  subtotal: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  summary: string;
}> {
  return apiFetch('/api/invoices', { method: 'POST', body: JSON.stringify(payload) });
}

export function saveShopProfile(
  profile: ShopProfile
): Promise<{ ok: boolean; shopProfile: ShopProfile }> {
  return apiFetch('/api/shop-profile', { method: 'POST', body: JSON.stringify(profile) });
}

export function payInvoice(
  id: number,
  paymentMethod: PaymentMethod = 'UPI'
): Promise<{ ok: boolean; summary: string }> {
  return apiFetch(`/api/invoices/${id}/pay`, {
    method: 'POST',
    body: JSON.stringify({ payment_method: paymentMethod }),
  });
}

export interface EmailDispatchResult {
  ok: boolean;
  delivery_mode: 'resend_live' | 'demo_simulated';
  recipient_email: string;
  customer_name: string;
  subject: string;
  body: string;
  mailto_url: string;
  summary: string;
}

export function sendInvoiceEmail(id: number, email?: string): Promise<EmailDispatchResult> {
  return apiFetch(`/api/invoices/${id}/send-email`, {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  });
}

export function sendSalesOrderEmail(id: number, email?: string): Promise<EmailDispatchResult> {
  return apiFetch(`/api/sales/orders/${id}/send-email`, {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  });
}

export function sendTransactionEmail(id: number, email?: string): Promise<EmailDispatchResult> {
  return apiFetch(`/api/transactions/${id}/send-email`, {
    method: 'POST',
    body: JSON.stringify(email ? { email } : {}),
  });
}

export interface StaffMember {
  id: number;
  name: string;
  role: string;
  status: 'in' | 'out' | 'none';
  last_at: string | null;
}

export interface StaffLog {
  id: number;
  employee_id: number;
  name: string;
  role: string;
  action: 'in' | 'out';
  created_at: string;
}

export interface StaffBoard {
  employees: StaffMember[];
  logs: StaffLog[];
}

export interface FridgeUnit {
  id: number;
  name: string;
  location: string;
  kind: 'chiller' | 'freezer' | 'deep_freezer';
  target_min: number;
  target_max: number;
  temperature_c: number;
  door_open: boolean;
  updated_at: string;
  alert: string | null;
}

export function fetchStaff(): Promise<StaffBoard> {
  return apiFetch('/api/addons/staff', { method: 'GET' });
}

export function addStaffMember(name: string, role: string): Promise<StaffBoard & { ok: boolean }> {
  return apiFetch('/api/addons/staff', { method: 'POST', body: JSON.stringify({ name, role }) });
}

export function punchStaff(id: number, action: 'in' | 'out'): Promise<StaffBoard & { ok: boolean }> {
  return apiFetch(`/api/addons/staff/${id}/punch`, {
    method: 'POST',
    body: JSON.stringify({ action }),
  });
}

export function registerFridge(payload: {
  name: string;
  location?: string;
  kind: 'freezer' | 'deep_freezer' | 'chiller';
}): Promise<{ ok: boolean; fridges: FridgeUnit[] }> {
  return apiFetch('/api/addons/fridges', { method: 'POST', body: JSON.stringify(payload) });
}

export function updateSkuFridge(
  id: number,
  fridgeId: number | null
): Promise<{ ok: boolean; id: number; fridge_id: number | null }> {
  return apiFetch(`/api/inventory/skus/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ fridge_id: fridgeId }),
  });
}

export function fetchFridges(): Promise<{ fridges: FridgeUnit[] }> {
  return apiFetch('/api/addons/fridges', { method: 'GET' });
}

export function readFridges(): Promise<{ ok: boolean; fridges: FridgeUnit[] }> {
  return apiFetch('/api/addons/fridges/read', { method: 'POST', body: '{}' });
}

export function enableBarcodePos(): Promise<{ ok: boolean; assigned: number }> {
  return apiFetch('/api/addons/scanner/enable', { method: 'POST', body: '{}' });
}

export function updateSkuBarcode(
  id: number,
  barcode: string
): Promise<{ ok: boolean; id: number; barcode: string }> {
  return apiFetch(`/api/inventory/skus/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ barcode }),
  });
}

export function checkoutScannedItems(payload: {
  items: Array<{ sku_id?: number; code?: string; qty: number }>;
  payment_mode: 'sale_cash' | 'sale_upi' | 'sale_khata';
  customer_id?: number | null;
  customer_name?: string | null;
  generate_gst_invoice?: boolean;
}): Promise<{
  ok: boolean;
  transaction: TransactionRecord;
  invoice: InvoiceRecord | null;
  subtotal: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  summary: string;
}> {
  return apiFetch('/api/addons/scanner/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function setFridgeDoor(id: number, open: boolean): Promise<{ ok: boolean; fridges: FridgeUnit[] }> {
  return apiFetch(`/api/addons/fridges/${id}/door`, {
    method: 'POST',
    body: JSON.stringify({ open }),
  });
}

export function fetchCctv(): Promise<CctvSnapshot> {
  return apiFetch('/api/addons/cctv', { method: 'GET' });
}

export function scanCctvFrame(): Promise<{ ok: boolean; summary: string; snapshot: CctvSnapshot }> {
  return apiFetch('/api/addons/cctv/scan', { method: 'POST', body: '{}' });
}

export function updateCctvAlert(
  id: number,
  status: 'dismissed' | 'cleared'
): Promise<{ ok: boolean; snapshot: CctvSnapshot }> {
  return apiFetch(`/api/addons/cctv/alerts/${id}`, {
    method: 'POST',
    body: JSON.stringify({ status }),
  });
}

export function fetchSystemTopology(): Promise<SystemTopologySnapshot> {
  return apiFetch('/api/system/topology', { method: 'GET' });
}

export function pingMcpServer(server: McpServerName): Promise<{
  ok: boolean;
  server: McpServerName;
  tool: string;
  latencyMs: number;
  summary: string;
}> {
  return apiFetch('/api/system/ping-mcp', { method: 'POST', body: JSON.stringify({ server }) });
}

export function invokeMcpTool(
  server: McpServerName,
  tool: string,
  args: Record<string, unknown> = {}
): Promise<{
  ok: boolean;
  server: McpServerName;
  tool: string;
  latencyMs: number;
  summary: string;
  data: unknown;
  sqliteDiff?: Array<{
    table: string;
    action: string;
    rowKey: string;
    before: unknown;
    after: unknown;
  }>;
  trace?: McpTraceEvent;
}> {
  return apiFetch('/api/system/invoke-mcp', {
    method: 'POST',
    body: JSON.stringify({ server, tool, args }),
  });
}

export function resetDemoData(pin?: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/demo/reset', {
    method: 'POST',
    body: JSON.stringify(pin ? { pin } : {}),
  });
}

export function wipeAdminDatabase(payload: {
  pin?: string;
  confirm?: string;
  wipeShopProfile?: boolean;
}): Promise<{ ok: boolean; state: 'wiped'; message: string }> {
  return apiFetch('/api/admin/database/wipe', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function seedAdminDatabase(payload: {
  pin?: string;
  confirm?: string;
  mode: 'reset' | 'topup';
  preserveShopProfile?: boolean;
}): Promise<{
  ok: boolean;
  state: 'seeded';
  message: string;
  counts?: {
    skusCount: number;
    customersCount: number;
    suppliersCount: number;
    transactionsCount: number;
  };
}> {
  return apiFetch('/api/admin/database/seed', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function syncAiSettings(settings: RuntimeAiSettings): Promise<{ ok: boolean; ai: AiModeStatus }> {
  saveStoredKeys(settings);
  return apiFetch('/api/settings', {
    method: 'POST',
    body: JSON.stringify(settings),
  });
}

export function subscribeTraceStream(
  onInit: (traces: McpTraceEvent[]) => void,
  onTrace: (trace: McpTraceEvent) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const es = new EventSource(`${API_BASE}/api/trace/stream`);
  es.onopen = () => onStatusChange?.(true);
  es.onerror = () => onStatusChange?.(false);

  es.addEventListener('init', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as McpTraceEvent[];
      onInit(parsed);
      onStatusChange?.(true);
    } catch {
      // Ignore
    }
  });

  es.addEventListener('trace', (ev) => {
    try {
      const parsed = JSON.parse((ev as MessageEvent).data) as McpTraceEvent;
      onTrace(parsed);
    } catch {
      // Ignore
    }
  });

  return () => {
    es.close();
    onStatusChange?.(false);
  };
}

export function speakText(
  text: string,
  audioBase64?: string | null,
  onEnd?: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  if (audioBase64) {
    const audio = new Audio(`data:audio/wav;base64,${audioBase64}`);
    audio.onended = () => onEnd?.();
    audio.onerror = () => onEnd?.();
    void audio.play().catch(() => onEnd?.());
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const activeBcp47 = uiLanguageToBcp47(loadMcpUiLang());
    const voices = window.speechSynthesis.getVoices();
    const indianVoice =
      voices.find((v) => v.lang.toLowerCase().includes(activeBcp47.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().includes('hi-in')) ||
      voices.find((v) => v.lang.toLowerCase().includes('en-in'));
    if (indianVoice) utter.voice = indianVoice;
    utter.lang = indianVoice?.lang || activeBcp47;
    utter.rate = 1.03;
    utter.onend = () => onEnd?.();
    utter.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utter);
    return () => {
      window.speechSynthesis.cancel();
    };
  }

  onEnd?.();
  return () => {};
}
