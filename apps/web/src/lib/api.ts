import type {
  AiModeStatus,
  KhataCustomer,
  McpTraceEvent,
  MorningBriefingPayload,
  OcrBillParseResult,
  RestockOrderGroup,
  RuntimeAiSettings,
  SkuRecord,
  Supplier,
  TransactionRecord,
  VoiceCommandResponse,
} from '@torus/shared';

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
  skus: SkuRecord[];
  customers: KhataCustomer[];
  totalKhataOutstanding: number;
  transactions: TransactionRecord[];
  suppliers: Supplier[];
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
  return headers;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: buildHeaders((init?.headers as Record<string, string>) || {}),
    });
  } catch {
    throw new Error('Cannot connect to Torus API server (port 3000). Start with "npm run dev".');
  }

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errJson = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      throw new Error(errJson.error || errJson.message || `Request failed (HTTP ${res.status})`);
    }
    if (contentType.includes('text/html') || res.status === 404) {
      throw new Error(
        'API endpoint not reachable. Make sure the backend server is running on port 3000 ("npm run dev").'
      );
    }
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text.slice(0, 180) || `HTTP ${res.status}`);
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
  return apiFetch<VoiceCommandResponse>('/api/voice/command', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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

export function commitBillBatches(payload: {
  supplier_id: number;
  invoice_no: string;
  items: Array<{
    sku_id: number;
    qty: number;
    unit_cost: number;
    expiry_date?: string;
    notes?: string;
  }>;
}): Promise<{ ok: boolean; summary: string }> {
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

export function recordKhataPayment(payload: {
  customer_name: string;
  amount: number;
  note?: string;
}): Promise<{ ok: boolean; summary: string }> {
  return apiFetch('/api/crm/payment', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createKhataCustomer(payload: {
  name: string;
  phone: string;
  address: string;
  credit_limit: number;
}): Promise<{ ok: boolean; customer: KhataCustomer }> {
  return apiFetch('/api/crm/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resetDemoData(): Promise<{ ok: boolean; message: string }> {
  return apiFetch('/api/demo/reset', { method: 'POST', body: '{}' });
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
    const voices = window.speechSynthesis.getVoices();
    const indianVoice =
      voices.find((v) => v.lang.toLowerCase().includes('hi-in')) ||
      voices.find((v) => v.lang.toLowerCase().includes('en-in'));
    if (indianVoice) utter.voice = indianVoice;
    utter.lang = indianVoice?.lang || 'en-IN';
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
