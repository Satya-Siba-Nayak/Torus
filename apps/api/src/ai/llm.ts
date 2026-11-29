import type {
  KhataCustomer,
  ModelAttemptTrace,
  ModelTelemetry,
  RuntimeAiSettings,
  SkuRecord,
  UiLanguage,
} from '@torus/shared';
import {
  formatHttpFailureReason,
  getRotatedKeyOrder,
  isAuthOrQuotaFailure,
  isRetryableHttpStatus,
  parseKeyPool,
  sanitizeAttemptReason,
} from './key-pool.js';

export interface LlmPlannedAction {
  provider: string;
  providerId?: string;
  modelUsed?: string;
  keySlot?: string;
  intent:
    | 'sale'
    | 'undo'
    | 'briefing'
    | 'restock'
    | 'khata_payment'
    | 'create_customer'
    | 'add_stock'
    | 'create_supplier'
    | 'fridge_watch'
    | 'staff_log'
    | 'cctv_floor'
    | 'query'
    | 'chat';
  queryKind?: 'sku_lookup' | 'khata_lookup' | 'customer_history';
  queryTarget?: string;
  addonAction?: 'in' | 'out' | 'list' | 'scan';
  directReply?: string;
  selfCorrectionNote?: string | null;
  paymentMode?: 'sale_cash' | 'sale_upi' | 'sale_khata';
  customerName?: string | null;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGstin?: string;
  customerCreditLimit?: number;
  openingBalance?: number;
  paymentAmount?: number;
  skuId?: number;
  skuQuery?: string;
  stockQty?: number;
  unitCost?: number;
  sellingPrice?: number;
  category?: string;
  baseUnit?: string;
  expiryDate?: string;
  notes?: string;
  supplierName?: string;
  supplierContact?: string;
  supplierPhone?: string;
  supplierCategory?: string;
  leadTimeDays?: number;
  items?: Array<{
    sku_query: string;
    quantity: number;
    unit?: string;
    prefer_newest_batch?: boolean;
  }>;
  amberNotes?: string[];
}

export interface ProviderPlanOptions {
  userName?: string;
  uiLang?: UiLanguage;
  attempts?: ModelAttemptTrace[];
  singleKeyLabel?: string;
  timeoutMs?: number;
}

export const GEMINI_FREE_TOOL_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
] as const;

export const OPENROUTER_FREE_TOOL_MODELS = [
  'openrouter/free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
] as const;

export const GROQ_TOOL_MODELS = ['llama-3.3-70b-versatile'] as const;

export const SARVAM_LLM_MODELS = ['sarvam-105b', 'sarvam-105b-conversations'] as const;

export function buildSystemPrompt(
  skus: SkuRecord[],
  customers: KhataCustomer[],
  userName?: string,
  uiLang: UiLanguage = 'en'
): string {
  const skuList = skus
    .map(
      (s) =>
        `#${s.id} ${s.name} (stock:${s.total_stock} ${s.base_unit}, ₹${s.selling_price}, aliases:${s.hinglish_aliases.slice(0, 3).join('/')})`
    )
    .join('\n');
  const custList = customers
    .map((c) => `#${c.id} ${c.name} (due: ₹${c.khata_balance})`)
    .join(', ');

  const cleanUser = (userName || '').trim();
  const userInstruction = cleanUser
    ? `You are speaking with ${cleanUser}. Address ${cleanUser} warmly by name when natural, without being overly verbose.\n`
    : '';

  const langInstruction =
    uiLang === 'hi'
      ? `Active UI Language: Hindi (हिन्दी). Always write your responses and direct replies naturally in Hindi (Devanagari script) unless the user explicitly requests a different language.\n`
      : uiLang === 'mr'
        ? `Active UI Language: Marathi (मराठी). Always write your responses and direct replies naturally in Marathi (Devanagari script) unless the user explicitly requests a different language.\n`
        : `Active UI Language: English. Respond clearly and concisely in English unless the user speaks in another language.\n`;

  return `You are Torus, a multilingual AI retail operations assistant for store owners.
Understand and reply naturally in ANY language the user speaks or types — English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi, Hinglish, or mixed-script speech. Match the user's language naturally and never restrict responses to Hinglish.
${langInstruction}${userInstruction}ALWAYS use the appropriate tool whenever the user wants to mutate or query store data:
- add/create/register a new customer (create_customer — ALWAYS call this tool when the user asks to add a customer; never just reply in text!)
- add stock to an existing SKU (add_stock_batch — e.g. "Add 15 pouches of Amul milk expiring 2026-12-05")
- create a new product SKU in inventory (create_sku — e.g. "Add 20 packs of Good Day Biscuits at ₹20")
- add/create a new wholesale supplier (create_supplier — e.g. "Add supplier Metro Wholesale phone 9820012345 category Beverages")
- record a sale (execute_sale — handle mid-sentence corrections, Indian pack/weight units like paav/darjan/patta/peti, fresh-batch overrides like "today's batch" / "aaj wala")
- undo last entry (undo_last_entry)
- get daily/morning briefing (run_morning_briefing)
- generate supplier restock orders (generate_whatsapp_restock)
- record a customer credit repayment (record_khata_payment)
- check stock of a product, customer balances, OR what a specific customer bought/ordered/owes (query_store_data with query_kind='sku_lookup' | 'khata_lookup' | 'customer_history')
If the user asks a general question that doesn't require mutating data, answer concisely and helpfully in their language using the store data below.
Store SKUs:
${skuList}
Customers: ${custList}`;
}

const TOOL_DECLARATIONS = [
  {
    name: 'execute_sale',
    description:
      'Deduct inventory (FEFO or newest-batch override) and create a cash, UPI, or credit ledger bill.',
    parameters: {
      type: 'object',
      properties: {
        payment_mode: { type: 'string', enum: ['sale_cash', 'sale_upi', 'sale_khata'] },
        customer_name: { type: 'string' },
        self_correction_note: { type: 'string' },
        amber_notes: { type: 'array', items: { type: 'string' } },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sku_query: { type: 'string' },
              quantity: { type: 'number' },
              unit: { type: 'string' },
              prefer_newest_batch: { type: 'boolean' },
            },
            required: ['sku_query', 'quantity'],
          },
        },
      },
      required: ['payment_mode', 'items'],
    },
  },
  {
    name: 'undo_last_entry',
    description: 'Roll back the most recent bill or customer credit ledger entry.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'run_morning_briefing',
    description: 'Run the Daily Store Briefing summarizing expiring batches, low stock, and receivables.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'generate_whatsapp_restock',
    description: 'Generate supplier-grouped WhatsApp restock messages for low-stock SKUs.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'record_khata_payment',
    description: 'Record a credit ledger repayment from a customer.',
    parameters: {
      type: 'object',
      properties: {
        customer_name: { type: 'string' },
        amount: { type: 'number' },
      },
      required: ['customer_name', 'amount'],
    },
  },
  {
    name: 'create_customer',
    description:
      'Add a new customer to the store CRM / credit ledger customer list with name and optional phone, email, address, GSTIN, credit limit, or opening balance.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        phone: { type: 'string' },
        email: { type: 'string' },
        address: { type: 'string' },
        gstin: { type: 'string' },
        credit_limit: { type: 'number' },
        opening_balance: { type: 'number' },
      },
      required: ['name'],
    },
  },
  {
    name: 'add_stock_batch',
    description:
      'Add a new dated stock batch to an existing store SKU (e.g. "Add 15 pouches of Amul milk expiring 2026-12-05").',
    parameters: {
      type: 'object',
      properties: {
        sku_id: { type: 'number' },
        sku_query: { type: 'string' },
        qty: { type: 'number' },
        unit_cost: { type: 'number' },
        expiry_date: { type: 'string', description: 'YYYY-MM-DD' },
        notes: { type: 'string' },
      },
      required: ['sku_query', 'qty'],
    },
  },
  {
    name: 'create_sku',
    description:
      'Create a brand-new product SKU in the store catalog with selling price, optional category, unit, opening stock qty, and expiry date.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        category: { type: 'string' },
        base_unit: { type: 'string' },
        selling_price: { type: 'number' },
        cost_price: { type: 'number' },
        opening_qty: { type: 'number' },
        expiry_date: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['name', 'selling_price'],
    },
  },
  {
    name: 'create_supplier',
    description:
      'Add a new wholesale supplier or distributor to the store supplier directory.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        contact_name: { type: 'string' },
        whatsapp_phone: { type: 'string' },
        category: { type: 'string' },
        lead_time_days: { type: 'number' },
      },
      required: ['name'],
    },
  },
  {
    name: 'list_fridges',
    description: 'Fridge Watch: list chillers, freezers, and deep freezers with temperature and open doors.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'list_employee_log',
    description: 'Employee Log: show who is signed in and the recent sign-in / sign-out punches.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'punch_employee',
    description: 'Employee Log: sign a named staff member in or out.',
    parameters: {
      type: 'object',
      properties: {
        employee_name: { type: 'string' },
        action: { type: 'string', enum: ['in', 'out'] },
      },
      required: ['employee_name', 'action'],
    },
  },
  {
    name: 'get_cctv_snapshot',
    description: 'CCTV Floor: report cameras, shelf attention, and open unpaid walk-out alerts.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'query_store_data',
    description:
      'Look up stock/batches of a SKU (sku_lookup), all customer balances (khata_lookup), or a specific customer purchase/order/invoice history (customer_history).',
    parameters: {
      type: 'object',
      properties: {
        query_kind: { type: 'string', enum: ['sku_lookup', 'khata_lookup', 'customer_history'] },
        query_target: { type: 'string' },
      },
      required: ['query_kind'],
    },
  },
];

function mapToolCallToPlan(
  name: string,
  args: Record<string, unknown>,
  meta: { provider: string; providerId: string; modelUsed: string; keySlot: string }
): LlmPlannedAction | null {
  const base = {
    provider: meta.provider,
    providerId: meta.providerId,
    modelUsed: meta.modelUsed,
    keySlot: meta.keySlot,
  };

  if (name === 'list_fridges') return { ...base, intent: 'fridge_watch' };
  if (name === 'list_employee_log') return { ...base, intent: 'staff_log', addonAction: 'list' };
  if (name === 'punch_employee') {
    return {
      ...base,
      intent: 'staff_log',
      addonAction: args.action === 'out' ? 'out' : 'in',
      queryTarget: String(args.employee_name || '').trim(),
    };
  }
  if (name === 'get_cctv_snapshot') return { ...base, intent: 'cctv_floor', addonAction: 'list' };
  if (name === 'undo_last_entry') return { ...base, intent: 'undo' };
  if (name === 'run_morning_briefing') return { ...base, intent: 'briefing' };
  if (name === 'generate_whatsapp_restock') return { ...base, intent: 'restock' };
  if (name === 'create_customer') {
    return {
      ...base,
      intent: 'create_customer',
      customerName: String(args.name || '').trim(),
      customerPhone: args.phone ? String(args.phone).trim() : undefined,
      customerEmail: args.email ? String(args.email).trim() : undefined,
      customerAddress: args.address ? String(args.address).trim() : undefined,
      customerGstin: args.gstin ? String(args.gstin).trim().toUpperCase() : undefined,
      customerCreditLimit:
        args.credit_limit !== undefined ? Number(args.credit_limit) : undefined,
      openingBalance:
        args.opening_balance !== undefined ? Number(args.opening_balance) : undefined,
    };
  }
  if (name === 'add_stock_batch') {
    return {
      ...base,
      intent: 'add_stock',
      skuId: args.sku_id !== undefined ? Number(args.sku_id) : undefined,
      skuQuery: String(args.sku_query || '').trim(),
      stockQty: Number(args.qty || 1),
      unitCost: args.unit_cost !== undefined ? Number(args.unit_cost) : undefined,
      expiryDate: args.expiry_date ? String(args.expiry_date).trim() : undefined,
      notes: args.notes ? String(args.notes).trim() : undefined,
    };
  }
  if (name === 'create_sku') {
    return {
      ...base,
      intent: 'add_stock',
      skuQuery: String(args.name || '').trim(),
      category: args.category ? String(args.category).trim() : undefined,
      baseUnit: args.base_unit ? String(args.base_unit).trim() : undefined,
      sellingPrice: args.selling_price !== undefined ? Number(args.selling_price) : undefined,
      unitCost: args.cost_price !== undefined ? Number(args.cost_price) : undefined,
      stockQty: args.opening_qty !== undefined ? Number(args.opening_qty) : undefined,
      expiryDate: args.expiry_date ? String(args.expiry_date).trim() : undefined,
    };
  }
  if (name === 'create_supplier') {
    return {
      ...base,
      intent: 'create_supplier',
      supplierName: String(args.name || '').trim(),
      supplierContact: args.contact_name ? String(args.contact_name).trim() : undefined,
      supplierPhone: args.whatsapp_phone ? String(args.whatsapp_phone).trim() : undefined,
      supplierCategory: args.category ? String(args.category).trim() : undefined,
      leadTimeDays:
        args.lead_time_days !== undefined ? Number(args.lead_time_days) : undefined,
    };
  }
  if (name === 'query_store_data') {
    return {
      ...base,
      intent: 'query',
      queryKind:
        (args.query_kind as 'sku_lookup' | 'khata_lookup' | 'customer_history') || 'sku_lookup',
      queryTarget: args.query_target ? String(args.query_target) : undefined,
    };
  }
  if (name === 'record_khata_payment') {
    return {
      ...base,
      intent: 'khata_payment',
      customerName: String(args.customer_name || ''),
      paymentAmount: Number(args.amount || 0),
    };
  }
  if (name === 'execute_sale') {
    return {
      ...base,
      intent: 'sale',
      paymentMode: (args.payment_mode as 'sale_cash' | 'sale_upi' | 'sale_khata') || 'sale_cash',
      customerName: args.customer_name ? String(args.customer_name) : null,
      selfCorrectionNote: args.self_correction_note ? String(args.self_correction_note) : null,
      amberNotes: Array.isArray(args.amber_notes) ? args.amber_notes.map(String) : [],
      items: Array.isArray(args.items)
        ? (args.items as Array<Record<string, unknown>>).map((i) => ({
            sku_query: String(i.sku_query || ''),
            quantity: Number(i.quantity || 1),
            unit: i.unit ? String(i.unit) : undefined,
            prefer_newest_batch: Boolean(i.prefer_newest_batch),
          }))
        : [],
    };
  }
  return null;
}

function recordAttempt(
  attempts: ModelAttemptTrace[] | undefined,
  entry: ModelAttemptTrace
): void {
  if (attempts) {
    attempts.push(entry);
  }
}

export async function planWithGemini(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKeyOrKeys: string | string[],
  model: string = GEMINI_FREE_TOOL_MODELS[0],
  options?: ProviderPlanOptions
): Promise<LlmPlannedAction | null> {
  const rotatedKeys = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys), {
    singleLabel: options?.singleKeyLabel,
  });
  if (rotatedKeys.length === 0) return null;

  const candidates = Array.from(new Set([model, ...GEMINI_FREE_TOOL_MODELS].filter(Boolean)));
  const timeoutMs = options?.timeoutMs ?? 8000;
  const systemPrompt = buildSystemPrompt(skus, customers, options?.userName, options?.uiLang);
  const deadKeys = new Set<string>();
  let lastErr: Error | null = null;

  for (const candidateModel of candidates) {
    for (const { key, slotLabel } of rotatedKeys) {
      if (deadKeys.has(key)) continue;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(key)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const startedAt = performance.now();

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: transcript }] }],
            tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
            toolConfig: { functionCallingConfig: { mode: 'AUTO' } },
            generationConfig: { temperature: 0.1 },
          }),
        });

        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

        if (!res.ok) {
          const reason = formatHttpFailureReason(res.status);
          lastErr = new Error(`Gemini (${candidateModel}) ${reason}`);
          recordAttempt(options?.attempts, {
            provider: 'gemini',
            model: candidateModel,
            keySlot: slotLabel,
            status: 'failed',
            reason,
            latencyMs,
          });

          if (res.status === 404) {
            break;
          }
          if (isAuthOrQuotaFailure(res.status)) {
            deadKeys.add(key);
            continue;
          }
          if (isRetryableHttpStatus(res.status)) {
            continue;
          }
          throw lastErr;
        }

        const json = (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                text?: string;
                functionCall?: { name: string; args?: Record<string, unknown> };
              }>;
            };
          }>;
        };
        const parts = json.candidates?.[0]?.content?.parts ?? [];
        const fnCall = parts.find((p) => p.functionCall)?.functionCall;
        if (fnCall) {
          const plan = mapToolCallToPlan(fnCall.name, fnCall.args ?? {}, {
            provider: `gemini:${candidateModel}`,
            providerId: 'gemini',
            modelUsed: candidateModel,
            keySlot: slotLabel,
          });
          if (plan) {
            recordAttempt(options?.attempts, {
              provider: 'gemini',
              model: candidateModel,
              keySlot: slotLabel,
              status: 'ok',
              latencyMs,
            });
            return plan;
          }
        }

        const textReply = parts
          .map((p) => p.text || '')
          .join(' ')
          .trim();
        if (textReply) {
          recordAttempt(options?.attempts, {
            provider: 'gemini',
            model: candidateModel,
            keySlot: slotLabel,
            status: 'ok',
            latencyMs,
          });
          return {
            provider: `gemini:${candidateModel}`,
            providerId: 'gemini',
            modelUsed: candidateModel,
            keySlot: slotLabel,
            intent: 'chat',
            directReply: textReply,
          };
        }

        recordAttempt(options?.attempts, {
          provider: 'gemini',
          model: candidateModel,
          keySlot: slotLabel,
          status: 'failed',
          reason: 'Empty model response',
          latencyMs,
        });
        lastErr = new Error(`Gemini (${candidateModel}) returned an empty response`);
      } catch (err) {
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        const reason = sanitizeAttemptReason(err, timeoutMs);
        lastErr = new Error(`Gemini (${candidateModel}) ${reason}`);
        recordAttempt(options?.attempts, {
          provider: 'gemini',
          model: candidateModel,
          keySlot: slotLabel,
          status: 'failed',
          reason,
          latencyMs,
        });
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (lastErr) throw lastErr;
  return null;
}

interface OpenAiCompatibleConfig {
  providerId: 'openrouter' | 'groq' | 'sarvam';
  providerLabel: string;
  endpoint: string;
  candidates: string[];
  buildHeaders: (key: string) => Record<string, string>;
  defaultTimeoutMs: number;
  allowBadRequestModelFallback: boolean;
}

async function planWithOpenAiCompatiblePool(
  config: OpenAiCompatibleConfig,
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKeyOrKeys: string | string[],
  options?: ProviderPlanOptions
): Promise<LlmPlannedAction | null> {
  const rotatedKeys = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys), {
    singleLabel: options?.singleKeyLabel,
  });
  if (rotatedKeys.length === 0) return null;

  const timeoutMs = options?.timeoutMs ?? config.defaultTimeoutMs;
  const systemPrompt = buildSystemPrompt(skus, customers, options?.userName, options?.uiLang);
  const tools = TOOL_DECLARATIONS.map((t) => ({ type: 'function', function: t }));
  const deadKeys = new Set<string>();
  let lastErr: Error | null = null;

  for (const candidateModel of config.candidates) {
    for (const { key, slotLabel } of rotatedKeys) {
      if (deadKeys.has(key)) continue;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const startedAt = performance.now();

      try {
        const res = await fetch(config.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...config.buildHeaders(key),
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: candidateModel,
            temperature: 0.1,
            tool_choice: 'auto',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: transcript },
            ],
            tools,
          }),
        });

        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));

        if (!res.ok) {
          const reason = formatHttpFailureReason(res.status);
          lastErr = new Error(`${config.providerLabel} (${candidateModel}) ${reason}`);
          recordAttempt(options?.attempts, {
            provider: config.providerId,
            model: candidateModel,
            keySlot: slotLabel,
            status: 'failed',
            reason,
            latencyMs,
          });

          if (res.status === 404 || (config.allowBadRequestModelFallback && res.status === 400)) {
            break;
          }
          if (isAuthOrQuotaFailure(res.status)) {
            deadKeys.add(key);
            continue;
          }
          if (isRetryableHttpStatus(res.status)) {
            continue;
          }
          throw lastErr;
        }

        const json = (await res.json()) as {
          model?: string;
          choices?: Array<{
            message?: {
              content?: string | null;
              tool_calls?: Array<{ function?: { name: string; arguments: string } }>;
            };
          }>;
        };

        const msg = json.choices?.[0]?.message;
        const call = msg?.tool_calls?.[0]?.function;
        const actualModel = json.model || candidateModel;

        if (call) {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(call.arguments || '{}');
          } catch {
            args = {};
          }
          const plan = mapToolCallToPlan(call.name, args, {
            provider: `${config.providerId}:${actualModel}`,
            providerId: config.providerId,
            modelUsed: actualModel,
            keySlot: slotLabel,
          });
          if (plan) {
            recordAttempt(options?.attempts, {
              provider: config.providerId,
              model: actualModel,
              keySlot: slotLabel,
              status: 'ok',
              latencyMs,
            });
            return plan;
          }
        }

        if (msg?.content && msg.content.trim()) {
          recordAttempt(options?.attempts, {
            provider: config.providerId,
            model: actualModel,
            keySlot: slotLabel,
            status: 'ok',
            latencyMs,
          });
          return {
            provider: `${config.providerId}:${actualModel}`,
            providerId: config.providerId,
            modelUsed: actualModel,
            keySlot: slotLabel,
            intent: 'chat',
            directReply: msg.content.trim(),
          };
        }

        recordAttempt(options?.attempts, {
          provider: config.providerId,
          model: candidateModel,
          keySlot: slotLabel,
          status: 'failed',
          reason: 'Empty model response',
          latencyMs,
        });
        lastErr = new Error(`${config.providerLabel} (${candidateModel}) returned an empty response`);
      } catch (err) {
        const latencyMs = Math.max(1, Math.round(performance.now() - startedAt));
        const reason = sanitizeAttemptReason(err, timeoutMs);
        lastErr = new Error(`${config.providerLabel} (${candidateModel}) ${reason}`);
        recordAttempt(options?.attempts, {
          provider: config.providerId,
          model: candidateModel,
          keySlot: slotLabel,
          status: 'failed',
          reason,
          latencyMs,
        });
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (lastErr) throw lastErr;
  return null;
}

export async function planWithOpenRouter(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKeyOrKeys: string | string[],
  model: string = OPENROUTER_FREE_TOOL_MODELS[0],
  options?: ProviderPlanOptions
): Promise<LlmPlannedAction | null> {
  const candidates = Array.from(new Set([model, ...OPENROUTER_FREE_TOOL_MODELS].filter(Boolean)));
  return planWithOpenAiCompatiblePool(
    {
      providerId: 'openrouter',
      providerLabel: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      candidates,
      buildHeaders: (key) => ({
        Authorization: `Bearer ${key}`,
        'HTTP-Referer': 'https://torus.workers.dev',
        'X-Title': 'Torus',
      }),
      defaultTimeoutMs: 10000,
      allowBadRequestModelFallback: true,
    },
    transcript,
    skus,
    customers,
    apiKeyOrKeys,
    options
  );
}

export async function planWithGroq(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKeyOrKeys: string | string[],
  model: string = GROQ_TOOL_MODELS[0],
  options?: ProviderPlanOptions
): Promise<LlmPlannedAction | null> {
  const candidates = Array.from(new Set([model, ...GROQ_TOOL_MODELS].filter(Boolean)));
  return planWithOpenAiCompatiblePool(
    {
      providerId: 'groq',
      providerLabel: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      candidates,
      buildHeaders: (key) => ({
        Authorization: `Bearer ${key}`,
      }),
      defaultTimeoutMs: 8000,
      allowBadRequestModelFallback: false,
    },
    transcript,
    skus,
    customers,
    apiKeyOrKeys,
    options
  );
}

/**
 * Worst-case paid fallback: Sarvam 105B OpenAI-compatible chat completions with tool calling.
 * Only called after Gemini, OpenRouter, and Groq have all failed or are unconfigured.
 */
export async function planWithSarvam105B(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKeyOrKeys: string | string[],
  model: string = SARVAM_LLM_MODELS[0],
  options?: ProviderPlanOptions
): Promise<LlmPlannedAction | null> {
  const candidates = Array.from(new Set([model, ...SARVAM_LLM_MODELS].filter(Boolean)));
  return planWithOpenAiCompatiblePool(
    {
      providerId: 'sarvam',
      providerLabel: 'Sarvam 105B',
      endpoint: 'https://api.sarvam.ai/v1/chat/completions',
      candidates,
      buildHeaders: (key) => ({
        'api-subscription-key': key,
      }),
      defaultTimeoutMs: 10000,
      allowBadRequestModelFallback: true,
    },
    transcript,
    skus,
    customers,
    apiKeyOrKeys,
    options
  );
}

export interface OrchestrateLlmInput {
  transcript: string;
  skus: SkuRecord[];
  customers: KhataCustomer[];
  geminiKeys: string[];
  openrouterKeys: string[];
  groqKeys: string[];
  sarvamKeys: string[];
  geminiKeySource?: 'header' | 'server';
  openrouterKeySource?: 'header' | 'server';
  groqKeySource?: 'header' | 'server';
  sarvamKeySource?: 'header' | 'server';
  geminiModel?: string;
  openrouterModel?: string;
  groqModel?: string;
  preferredProvider?: RuntimeAiSettings['preferredProvider'];
  userName?: string;
  uiLang?: UiLanguage;
}

export async function orchestrateLlmPlan(
  input: OrchestrateLlmInput
): Promise<{ plan: LlmPlannedAction | null; attempts: ModelAttemptTrace[] }> {
  const attempts: ModelAttemptTrace[] = [];

  const providerOrder: Array<'gemini' | 'openrouter' | 'groq' | 'sarvam'> =
    input.preferredProvider === 'openrouter'
      ? ['openrouter', 'gemini', 'groq', 'sarvam']
      : input.preferredProvider === 'groq'
        ? ['groq', 'gemini', 'openrouter', 'sarvam']
        : input.preferredProvider === 'sarvam'
          ? ['sarvam', 'gemini', 'openrouter', 'groq']
          : ['gemini', 'openrouter', 'groq', 'sarvam'];

  const labelFor = (source?: 'header' | 'server') =>
    source === 'header' ? 'Custom Key' : 'Server Key';

  for (const provider of providerOrder) {
    if (provider === 'gemini' && input.geminiKeys.length > 0) {
      try {
        const plan = await planWithGemini(
          input.transcript,
          input.skus,
          input.customers,
          input.geminiKeys,
          input.geminiModel || GEMINI_FREE_TOOL_MODELS[0],
          {
            userName: input.userName,
            uiLang: input.uiLang,
            attempts,
            singleKeyLabel: labelFor(input.geminiKeySource),
          }
        );
        if (plan) return { plan, attempts };
      } catch {
        // Proceed to next provider
      }
    } else if (provider === 'openrouter' && input.openrouterKeys.length > 0) {
      try {
        const plan = await planWithOpenRouter(
          input.transcript,
          input.skus,
          input.customers,
          input.openrouterKeys,
          input.openrouterModel || OPENROUTER_FREE_TOOL_MODELS[0],
          {
            userName: input.userName,
            uiLang: input.uiLang,
            attempts,
            singleKeyLabel: labelFor(input.openrouterKeySource),
          }
        );
        if (plan) return { plan, attempts };
      } catch {
        // Proceed to next provider
      }
    } else if (provider === 'groq' && input.groqKeys.length > 0) {
      try {
        const plan = await planWithGroq(
          input.transcript,
          input.skus,
          input.customers,
          input.groqKeys,
          input.groqModel || GROQ_TOOL_MODELS[0],
          {
            userName: input.userName,
            uiLang: input.uiLang,
            attempts,
            singleKeyLabel: labelFor(input.groqKeySource),
          }
        );
        if (plan) return { plan, attempts };
      } catch {
        // Proceed to next provider
      }
    } else if (provider === 'sarvam' && input.sarvamKeys.length > 0) {
      try {
        const plan = await planWithSarvam105B(
          input.transcript,
          input.skus,
          input.customers,
          input.sarvamKeys,
          SARVAM_LLM_MODELS[0],
          {
            userName: input.userName,
            uiLang: input.uiLang,
            attempts,
            singleKeyLabel: labelFor(input.sarvamKeySource),
          }
        );
        if (plan) return { plan, attempts };
      } catch {
        // Fall through to built-in deterministic engine
      }
    }
  }

  return { plan: null, attempts };
}

export function buildModelTelemetry(
  plan: LlmPlannedAction | null,
  attempts: ModelAttemptTrace[],
  fallbackLatencyMs = 1
): ModelTelemetry {
  if (plan) {
    const failedAttempts = attempts.filter((a) => a.status === 'failed');
    const didFailover = failedAttempts.length > 0;
    const providerUsed = plan.providerId || plan.provider.split(':')[0] || 'unknown';
    const modelUsed =
      plan.modelUsed || plan.provider.split(':').slice(1).join(':') || plan.provider;
    const keySlot = plan.keySlot;

    let failoverSummary: string | null = null;
    if (didFailover) {
      const firstFail = failedAttempts[0];
      failoverSummary = `Failed over after ${failedAttempts.length} attempt${
        failedAttempts.length > 1 ? 's' : ''
      } (${firstFail.provider}/${firstFail.model}${
        firstFail.keySlot ? ` ${firstFail.keySlot}` : ''
      }: ${firstFail.reason || 'failed'}) → ${providerUsed}/${modelUsed}${
        keySlot ? ` (${keySlot})` : ''
      }`;
    }

    return {
      providerUsed,
      modelUsed,
      keySlot,
      didFailover,
      failoverSummary,
      attempts,
    };
  }

  const finalAttempts: ModelAttemptTrace[] = [
    ...attempts,
    {
      provider: 'torus-fast',
      model: 'deterministic-parser',
      status: 'ok',
      latencyMs: Math.max(1, Math.round(fallbackLatencyMs)),
    },
  ];
  const didFailover = attempts.length > 0;
  return {
    providerUsed: 'torus-fast',
    modelUsed: 'deterministic-parser',
    didFailover,
    failoverSummary: didFailover
      ? `All ${attempts.length} live AI attempt${attempts.length > 1 ? 's' : ''} failed — fell back to Torus Fast built-in engine`
      : null,
    attempts: finalAttempts,
  };
}
