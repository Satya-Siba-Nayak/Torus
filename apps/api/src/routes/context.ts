import type { Context } from 'hono';
import type { DbAdapter } from '@torus/db';
import {
  normalizeUiLanguage,
  roundMoney,
  uiLanguageToBcp47,
  type AiModeStatus,
  type InvoiceRecord,
  type McpTraceEvent,
  type MorningBriefingPayload,
  type RuntimeAiSettings,
  type SalesOrderRecord,
  type ShopProfile,
  type UiLanguage,
} from '@torus/shared';
import { parseKeyPool } from '../ai/key-pool.js';
import { synthesizeWithBulbulV4Flash } from '../ai/sarvam.js';
import { McpOrchestratorClient, type McpEndpointsConfig } from '../mcp-client.js';

export type AppBindings = {
  db?: DbAdapter;
  envSettings?: RuntimeAiSettings;
};

export type AppContext = Context<{ Bindings: AppBindings }>;

export interface AppFactoryOptions {
  getDb: (c?: AppContext) => DbAdapter;
  mcpConfig: McpEndpointsConfig;
  envSettings?: RuntimeAiSettings;
  getEnvSettings?: (c?: AppContext) => RuntimeAiSettings | undefined;
  proxyRemoteMcpEndpoints?: boolean;
}

export interface ResolvedAiSettings extends RuntimeAiSettings {
  geminiKeys: string[];
  openrouterKeys: string[];
  groqKeys: string[];
  sarvamKeys: string[];
  geminiKeySource: 'header' | 'server';
  openrouterKeySource: 'header' | 'server';
  groqKeySource: 'header' | 'server';
  sarvamKeySource: 'header' | 'server';
  userName?: string;
  uiLang: UiLanguage;
  managedByServer: boolean;
}

function parseUserNameHeader(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    decoded = trimmed;
  }
  const clean = decoded.replace(/[\r\n\t]+/g, ' ').trim();
  return clean ? clean.slice(0, 64) : undefined;
}

function resolveKeyPoolWithSource(
  headerValue: string | null,
  overrideKeys: string[] | undefined,
  overrideKey: string | undefined,
  envKeys: string[] | undefined,
  envKey: string | undefined
): { keys: string[]; source: 'header' | 'server' } {
  const headerPool = parseKeyPool(headerValue ?? undefined);
  if (headerPool.length > 0) {
    return { keys: headerPool, source: 'header' };
  }
  const overridePool = parseKeyPool(overrideKeys, overrideKey);
  if (overridePool.length > 0) {
    return { keys: overridePool, source: 'server' };
  }
  return { keys: parseKeyPool(envKeys, envKey), source: 'server' };
}

export function resolveAiSettings(
  envSettings: RuntimeAiSettings | undefined,
  runtimeOverrides: RuntimeAiSettings,
  headers: Headers
): ResolvedAiSettings {
  const sarvam = resolveKeyPoolWithSource(
    headers.get('x-sarvam-key'),
    runtimeOverrides.sarvamApiKeys,
    runtimeOverrides.sarvamApiKey,
    envSettings?.sarvamApiKeys,
    envSettings?.sarvamApiKey
  );
  const gemini = resolveKeyPoolWithSource(
    headers.get('x-gemini-key'),
    runtimeOverrides.geminiApiKeys,
    runtimeOverrides.geminiApiKey,
    envSettings?.geminiApiKeys,
    envSettings?.geminiApiKey
  );
  const groq = resolveKeyPoolWithSource(
    headers.get('x-groq-key'),
    runtimeOverrides.groqApiKeys,
    runtimeOverrides.groqApiKey,
    envSettings?.groqApiKeys,
    envSettings?.groqApiKey
  );
  const openrouter = resolveKeyPoolWithSource(
    headers.get('x-openrouter-key'),
    runtimeOverrides.openrouterApiKeys,
    runtimeOverrides.openrouterApiKey,
    envSettings?.openrouterApiKeys,
    envSettings?.openrouterApiKey
  );

  const serverHasAnyKey =
    parseKeyPool(
      envSettings?.geminiApiKeys,
      envSettings?.geminiApiKey,
      envSettings?.openrouterApiKeys,
      envSettings?.openrouterApiKey,
      envSettings?.groqApiKeys,
      envSettings?.groqApiKey,
      envSettings?.sarvamApiKeys,
      envSettings?.sarvamApiKey
    ).length > 0;

  const preferredHeader = headers.get('x-preferred-provider')?.trim() as
    | RuntimeAiSettings['preferredProvider']
    | undefined;

  return {
    sarvamApiKey: sarvam.keys[0],
    geminiApiKey: gemini.keys[0],
    groqApiKey: groq.keys[0],
    openrouterApiKey: openrouter.keys[0],
    sarvamApiKeys: sarvam.keys,
    geminiApiKeys: gemini.keys,
    groqApiKeys: groq.keys,
    openrouterApiKeys: openrouter.keys,
    sarvamKeys: sarvam.keys,
    geminiKeys: gemini.keys,
    groqKeys: groq.keys,
    openrouterKeys: openrouter.keys,
    sarvamKeySource: sarvam.source,
    geminiKeySource: gemini.source,
    openrouterKeySource: openrouter.source,
    groqKeySource: groq.source,
    geminiModel:
      headers.get('x-gemini-model')?.trim() ||
      runtimeOverrides.geminiModel ||
      envSettings?.geminiModel ||
      'gemini-3.8-flash',
    groqModel:
      headers.get('x-groq-model')?.trim() ||
      runtimeOverrides.groqModel ||
      envSettings?.groqModel ||
      'llama-3.3-70b-versatile',
    openrouterModel:
      headers.get('x-openrouter-model')?.trim() ||
      runtimeOverrides.openrouterModel ||
      envSettings?.openrouterModel ||
      'openrouter/free',
    preferredProvider:
      preferredHeader || runtimeOverrides.preferredProvider || envSettings?.preferredProvider || 'sarvam',
    userName: parseUserNameHeader(headers.get('x-user-name')),
    uiLang: normalizeUiLanguage(headers.get('x-ui-lang')),
    managedByServer: serverHasAnyKey || Boolean(envSettings?.hideKeySettings),
  };
}

export function computeAiStatus(settings: ResolvedAiSettings): AiModeStatus {
  const hasSarvamKey = settings.sarvamKeys.length > 0;
  const hasGeminiKey = settings.geminiKeys.length > 0;
  const hasGroqKey = settings.groqKeys.length > 0;
  const hasOpenRouterKey = settings.openrouterKeys.length > 0;
  const isLive = hasSarvamKey || hasGeminiKey || hasGroqKey || hasOpenRouterKey;

  let llmProvider = 'Built-in Fast Engine';
  if (settings.preferredProvider === 'openrouter' && hasOpenRouterKey) {
    llmProvider = `OpenRouter (${settings.openrouterModel || 'openrouter/free'})`;
  } else if (settings.preferredProvider === 'groq' && hasGroqKey) {
    llmProvider = `Groq ${settings.groqModel || 'llama-3.3-70b-versatile'}`;
  } else if (hasSarvamKey && (settings.preferredProvider === 'sarvam' || settings.preferredProvider === 'auto' || !settings.preferredProvider)) {
    llmProvider = 'Sarvam 105B (sarvam-105b)';
  } else if (hasGeminiKey) {
    const fallbacks = [
      hasOpenRouterKey ? 'OpenRouter' : '',
      hasGroqKey ? 'Groq' : '',
      hasSarvamKey ? 'Sarvam 105B' : '',
    ].filter(Boolean);
    llmProvider = `${settings.geminiModel || 'gemini-3.8-flash'}${
      fallbacks.length > 0 ? ` + ${fallbacks.join(' + ')}` : ''
    }`;
  } else if (hasOpenRouterKey) {
    llmProvider = `OpenRouter (${settings.openrouterModel || 'openrouter/free'})`;
  } else if (hasGroqKey) {
    llmProvider = `Groq ${settings.groqModel || 'llama-3.3-70b-versatile'}`;
  } else if (hasSarvamKey) {
    llmProvider = 'Sarvam 105B (sarvam-105b)';
  }

  return {
    mode: isLive ? 'live_ai' : 'zero_key_demo',
    hasSarvamKey,
    hasGeminiKey,
    hasGroqKey,
    hasOpenRouterKey,
    keyPoolCounts: {
      gemini: settings.geminiKeys.length,
      openrouter: settings.openrouterKeys.length,
      groq: settings.groqKeys.length,
      sarvam: settings.sarvamKeys.length,
    },
    managedByServer: settings.managedByServer,
    sttProvider: hasSarvamKey ? 'Sarvam Dictate (Custom Vocab)' : 'Browser Web Speech API',
    ttsProvider: hasSarvamKey ? 'Sarvam Bulbul v4 Flash' : 'Browser SpeechSynthesis',
    ocrProvider:
      hasSarvamKey && hasGeminiKey
        ? 'Sarvam OCR (Default) + Gemini Vision Fallback'
        : hasSarvamKey
          ? 'Sarvam OCR (Default)'
          : hasGeminiKey
            ? 'Gemini Vision (Sarvam Fallback)'
            : 'Demo Bill Parser',
    llmProvider,
  };
}

export async function loadShopProfile(db: DbAdapter): Promise<ShopProfile> {
  try {
    const row = await db.get<Record<string, unknown>>(
      'SELECT shop_name, gstin, address, phone, email, state_name FROM shop_profile WHERE id = 1'
    );
    if (row) {
      return {
        shopName: String(row.shop_name || 'Torus Retail Mart'),
        gstin: String(row.gstin || ''),
        address: String(row.address || ''),
        phone: String(row.phone || ''),
        email: String(row.email || ''),
        stateName: String(row.state_name || 'Maharashtra (27)'),
      };
    }
  } catch {
    // Fallback if table not initialized yet
  }
  return {
    shopName: 'Torus Retail Mart',
    gstin: '',
    address: '',
    phone: '',
    email: '',
    stateName: 'Maharashtra (27)',
  };
}

export async function buildMorningBriefing(
  mcp: McpOrchestratorClient,
  traceId: string,
  mode: 'live_ai' | 'zero_key_demo',
  sarvamApiKeys?: string | string[],
  uiLang: UiLanguage = 'en'
): Promise<{ briefing: MorningBriefingPayload; traces: McpTraceEvent[] }> {
  const traces: McpTraceEvent[] = [];
  const invRes = await mcp.callTool<{
    expiring_tomorrow: MorningBriefingPayload['expiring_tomorrow'];
    low_stock: MorningBriefingPayload['low_stock'];
    dead_stock: MorningBriefingPayload['dead_stock'];
  }>('inventory_mcp', 'get_morning_briefing_data', {}, { traceId, mode });
  traces.push(invRes.trace);

  const khataRes = await mcp.callTool<{ total_outstanding: number }>(
    'billing_khata_mcp',
    'get_khata_ledger',
    {},
    { traceId, mode }
  );
  traces.push(khataRes.trace);

  const exp = invRes.data.expiring_tomorrow ?? [];
  const low = invRes.data.low_stock ?? [];
  const dead = invRes.data.dead_stock ?? [];
  const totalKhata = Number(khataRes.data.total_outstanding ?? 0);

  const expSummary =
    exp.length > 0
      ? `${exp.length} batch${exp.length > 1 ? 'es' : ''} expiring tomorrow: ${exp
          .slice(0, 3)
          .map((e) => `${e.qty_remaining} ${e.base_unit} ${e.sku_name.split(' ').slice(0, 3).join(' ')}`)
          .join(', ')}. Prioritize selling these first.`
      : 'No batches are expiring tomorrow.';

  const lowSummary =
    low.length > 0
      ? `${low.length} item${low.length > 1 ? 's are' : ' is'} below reorder threshold, including ${low
          .slice(0, 3)
          .map((l) => `${l.sku_name.split(' ').slice(0, 2).join(' ')} (${l.total_stock} ${l.base_unit} left)`)
          .join(', ')}.`
      : 'All staple items are well stocked.';

  const deadSummary =
    dead.length > 0
      ? `${dead.length} slow-moving items haven't sold in 30+ days (${dead
          .map((d) => `${d.sku_name.split(' ').slice(0, 2).join(' ')} — ₹${d.tied_up_capital}`)
          .join(', ')}). Consider discounting or bundling them.`
      : 'No slow-moving dead stock over 30 days.';

  const formattedKhata = Math.round(totalKhata).toLocaleString('en-IN');
  const spokenScript =
    uiLang === 'hi'
      ? `दैनिक स्टोर ब्रीफिंग: कल एक्सपायर होने वाले बैच ${exp.length}, कम स्टॉक आइटम ${low.length}, धीमा स्टॉक ${dead.length}, और कुल ग्राहक खाता बकाया ₹${formattedKhata} है।`
      : uiLang === 'mr'
        ? `दैनिक स्टोअर माहिती: उद्या एक्सपायर होणारे बॅच ${exp.length}, कमी स्टॉक वस्तू ${low.length}, मंद स्टॉक ${dead.length}, आणि एकूण ग्राहक खाते येणेबाकी ₹${formattedKhata} आहे.`
        : `Daily Store Briefing: ${expSummary} ${lowSummary} ${deadSummary} Total customer receivables stand at ₹${formattedKhata}.`;

  let audioBase64: string | null = null;
  let ttsProvider: 'sarvam_bulbul_v4_flash' | 'browser_web_speech' = 'browser_web_speech';

  const sarvamPool = parseKeyPool(sarvamApiKeys);
  if (sarvamPool.length > 0) {
    const tts = await synthesizeWithBulbulV4Flash(
      spokenScript,
      sarvamPool,
      uiLanguageToBcp47(uiLang)
    );
    audioBase64 = tts.audioBase64;
    ttsProvider = tts.provider;
  }

  return {
    briefing: {
      generated_at: new Date().toISOString(),
      greeting_hinglish:
        uiLang === 'hi'
          ? 'दैनिक स्टोर ब्रीफिंग'
          : uiLang === 'mr'
            ? 'दैनिक स्टोअर माहिती'
            : 'Daily Store Briefing',
      spoken_script: spokenScript,
      expiring_tomorrow: exp,
      low_stock: low,
      dead_stock: dead,
      total_khata_outstanding: totalKhata,
      audio_base64: audioBase64,
      tts_provider: ttsProvider,
    },
    traces,
  };
}

export function mapSalesOrderRow(r: Record<string, unknown>): SalesOrderRecord {
  return {
    id: Number(r.id),
    order_number: String(r.order_number),
    customer_id: r.customer_id !== null && r.customer_id !== undefined ? Number(r.customer_id) : null,
    customer_name: String(r.customer_name),
    status: String(r.status) as SalesOrderRecord['status'],
    items: (() => {
      try {
        return JSON.parse(String(r.items_json));
      } catch {
        return [];
      }
    })(),
    subtotal: roundMoney(Number(r.subtotal)),
    tax_amount: roundMoney(Number(r.tax_amount)),
    total_amount: roundMoney(Number(r.total_amount)),
    notes: r.notes ? String(r.notes) : null,
    created_at: String(r.created_at),
  };
}

export function mapInvoiceRow(r: Record<string, unknown>): InvoiceRecord {
  return {
    id: Number(r.id),
    invoice_number: String(r.invoice_number),
    sales_order_id:
      r.sales_order_id !== null && r.sales_order_id !== undefined ? Number(r.sales_order_id) : null,
    customer_id: r.customer_id !== null && r.customer_id !== undefined ? Number(r.customer_id) : null,
    customer_name: String(r.customer_name),
    status: String(r.status) as InvoiceRecord['status'],
    items: (() => {
      try {
        return JSON.parse(String(r.items_json));
      } catch {
        return [];
      }
    })(),
    subtotal: roundMoney(Number(r.subtotal)),
    cgst_amount: roundMoney(Number(r.cgst_amount)),
    sgst_amount: roundMoney(Number(r.sgst_amount)),
    total_amount: roundMoney(Number(r.total_amount)),
    amount_paid: roundMoney(Number(r.amount_paid)),
    due_date: String(r.due_date),
    paid_at: r.paid_at ? String(r.paid_at) : null,
    created_at: String(r.created_at),
  };
}

export interface AppRouteContext {
  options: AppFactoryOptions;
  getDb: (c: AppContext) => Promise<DbAdapter>;
  getDbRaw: (c: AppContext) => DbAdapter;
  getSettings: (c: AppContext) => ResolvedAiSettings;
  getAdminResetPin: (c: AppContext) => string | undefined;
  getAiStatus: (c: AppContext) => AiModeStatus;
  getMcp: (db: DbAdapter) => McpOrchestratorClient;
  updateRuntimeOverrides: (body: RuntimeAiSettings) => void;
}

export function createAppRouteContext(options: AppFactoryOptions): AppRouteContext {
  const runtimeOverrides: RuntimeAiSettings = {};

  const getDbRaw = (c: AppContext): DbAdapter => options.getDb(c);
  const getDb = async (c: AppContext): Promise<DbAdapter> => {
    const db = options.getDb(c);
    await db.ensureSeeded();
    return db;
  };
  const getSettings = (c: AppContext): ResolvedAiSettings => {
    const envSettings = options.getEnvSettings?.(c) ?? options.envSettings;
    return resolveAiSettings(envSettings, runtimeOverrides, c.req.raw.headers);
  };
  const getAdminResetPin = (c: AppContext): string | undefined => {
    const envSettings = options.getEnvSettings?.(c) ?? options.envSettings;
    const pin = envSettings?.adminResetPin?.trim();
    return pin ? pin : undefined;
  };
  const getAiStatus = (c: AppContext): AiModeStatus => computeAiStatus(getSettings(c));
  const getMcp = (db: DbAdapter): McpOrchestratorClient =>
    new McpOrchestratorClient(db, options.mcpConfig);

  const updateRuntimeOverrides = (body: RuntimeAiSettings) => {
    if (body.sarvamApiKeys !== undefined) {
      const pool = parseKeyPool(body.sarvamApiKeys);
      runtimeOverrides.sarvamApiKeys = pool;
      runtimeOverrides.sarvamApiKey = pool[0] ?? '';
    } else if (body.sarvamApiKey !== undefined) {
      const pool = parseKeyPool(body.sarvamApiKey);
      runtimeOverrides.sarvamApiKey = body.sarvamApiKey.trim();
      runtimeOverrides.sarvamApiKeys = pool;
    }

    if (body.geminiApiKeys !== undefined) {
      const pool = parseKeyPool(body.geminiApiKeys);
      runtimeOverrides.geminiApiKeys = pool;
      runtimeOverrides.geminiApiKey = pool[0] ?? '';
    } else if (body.geminiApiKey !== undefined) {
      const pool = parseKeyPool(body.geminiApiKey);
      runtimeOverrides.geminiApiKey = body.geminiApiKey.trim();
      runtimeOverrides.geminiApiKeys = pool;
    }

    if (body.groqApiKeys !== undefined) {
      const pool = parseKeyPool(body.groqApiKeys);
      runtimeOverrides.groqApiKeys = pool;
      runtimeOverrides.groqApiKey = pool[0] ?? '';
    } else if (body.groqApiKey !== undefined) {
      const pool = parseKeyPool(body.groqApiKey);
      runtimeOverrides.groqApiKey = body.groqApiKey.trim();
      runtimeOverrides.groqApiKeys = pool;
    }

    if (body.openrouterApiKeys !== undefined) {
      const pool = parseKeyPool(body.openrouterApiKeys);
      runtimeOverrides.openrouterApiKeys = pool;
      runtimeOverrides.openrouterApiKey = pool[0] ?? '';
    } else if (body.openrouterApiKey !== undefined) {
      const pool = parseKeyPool(body.openrouterApiKey);
      runtimeOverrides.openrouterApiKey = body.openrouterApiKey.trim();
      runtimeOverrides.openrouterApiKeys = pool;
    }

    if (body.geminiModel) runtimeOverrides.geminiModel = body.geminiModel.trim();
    if (body.groqModel) runtimeOverrides.groqModel = body.groqModel.trim();
    if (body.openrouterModel) runtimeOverrides.openrouterModel = body.openrouterModel.trim();
    if (body.preferredProvider) runtimeOverrides.preferredProvider = body.preferredProvider;
  };

  return {
    options,
    getDb,
    getDbRaw,
    getSettings,
    getAdminResetPin,
    getAiStatus,
    getMcp,
    updateRuntimeOverrides,
  };
}
