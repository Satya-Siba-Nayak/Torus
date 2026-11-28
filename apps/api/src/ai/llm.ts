import type { KhataCustomer, SkuRecord } from '@torus/shared';

export interface LlmPlannedAction {
  provider: string;
  intent: 'sale' | 'undo' | 'briefing' | 'restock' | 'khata_payment' | 'query';
  queryKind?: 'sku_lookup' | 'khata_lookup';
  queryTarget?: string;
  selfCorrectionNote?: string | null;
  paymentMode?: 'sale_cash' | 'sale_upi' | 'sale_khata';
  customerName?: string | null;
  paymentAmount?: number;
  items?: Array<{
    sku_query: string;
    quantity: number;
    unit?: string;
    prefer_newest_batch?: boolean;
  }>;
  amberNotes?: string[];
}

function buildSystemPrompt(skus: SkuRecord[], customers: KhataCustomer[]): string {
  const skuList = skus
    .map(
      (s) =>
        `#${s.id} ${s.name} (unit:${s.base_unit}, aliases:${s.hinglish_aliases.slice(0, 4).join('/')})`
    )
    .join('\n');
  const custList = customers.map((c) => `#${c.id} ${c.name}`).join(', ');

  return `You are Torus, a voice-first retail AI assistant for Indian shopkeepers.
Convert natural Hinglish or English voice/chat commands into ONE structured tool call.
Handle mid-sentence self-corrections (e.g., "teen nahi do"), colloquial Indian units (paav, darjan, patta, peti, aadha kilo), newest-batch FEFO overrides ("aaj wala doodh", "fresh batch" -> prefer_newest_batch: true), and stock/Khata balance questions.
Store SKUs:
${skuList}
Customers: ${custList}`;
}

const TOOL_DECLARATIONS = [
  {
    name: 'execute_sale',
    description:
      'Deduct inventory (FEFO or newest-batch override) and create a cash/UPI/Khata bill.',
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
    description: 'Roll back the most recent bill or Khata entry.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'run_morning_briefing',
    description: 'Run Morning Galla Briefing ("Aaj kya dhyan rakhna hai?").',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'generate_whatsapp_restock',
    description: 'Generate supplier-grouped WhatsApp restock messages for low-stock SKUs.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'record_khata_payment',
    description: 'Record a Khata udhaar repayment from a customer.',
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
    name: 'query_store_data',
    description: 'Answer a shopkeeper question about current stock/batches of a SKU or Khata customer balances.',
    parameters: {
      type: 'object',
      properties: {
        query_kind: { type: 'string', enum: ['sku_lookup', 'khata_lookup'] },
        query_target: { type: 'string' },
      },
      required: ['query_kind'],
    },
  },
];

function mapToolCallToPlan(
  name: string,
  args: Record<string, unknown>,
  provider: string
): LlmPlannedAction | null {
  if (name === 'undo_last_entry') return { provider, intent: 'undo' };
  if (name === 'run_morning_briefing') return { provider, intent: 'briefing' };
  if (name === 'generate_whatsapp_restock') return { provider, intent: 'restock' };
  if (name === 'query_store_data') {
    return {
      provider,
      intent: 'query',
      queryKind: (args.query_kind as 'sku_lookup' | 'khata_lookup') || 'sku_lookup',
      queryTarget: args.query_target ? String(args.query_target) : undefined,
    };
  }
  if (name === 'record_khata_payment') {
    return {
      provider,
      intent: 'khata_payment',
      customerName: String(args.customer_name || ''),
      paymentAmount: Number(args.amount || 0),
    };
  }
  if (name === 'execute_sale') {
    return {
      provider,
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

export async function planWithGemini(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKey: string,
  model = 'gemini-3.8-flash'
): Promise<LlmPlannedAction | null> {
  const candidates = Array.from(
    new Set([model, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean))
  );

  let lastErr: Error | null = null;

  for (const candidateModel of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemPrompt(skus, customers) }] },
          contents: [{ role: 'user', parts: [{ text: transcript }] }],
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
          toolConfig: { functionCallingConfig: { mode: 'ANY' } },
          generationConfig: { temperature: 0.1 },
        }),
      });

      if (!res.ok) {
        lastErr = new Error(`Gemini (${candidateModel}) HTTP ${res.status}`);
        // Retry next stable Flash model on 404/429/503/500
        if ([404, 429, 500, 502, 503, 504].includes(res.status)) {
          continue;
        }
        throw lastErr;
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ functionCall?: { name: string; args?: Record<string, unknown> } }>;
          };
        }>;
      };
      const fnCall = json.candidates?.[0]?.content?.parts?.find((p) => p.functionCall)?.functionCall;
      if (!fnCall) return null;
      return mapToolCallToPlan(fnCall.name, fnCall.args ?? {}, `gemini:${candidateModel}`);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastErr) throw lastErr;
  return null;
}

export async function planWithGroq(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKey: string,
  model = 'llama-3.3-70b-versatile'
): Promise<LlmPlannedAction | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.1,
        tool_choice: 'required',
        messages: [
          { role: 'system', content: buildSystemPrompt(skus, customers) },
          { role: 'user', content: transcript },
        ],
        tools: TOOL_DECLARATIONS.map((t) => ({
          type: 'function',
          function: t,
        })),
      }),
    });

    if (!res.ok) {
      throw new Error(`Groq API HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          tool_calls?: Array<{ function?: { name: string; arguments: string } }>;
        };
      }>;
    };
    const call = json.choices?.[0]?.message?.tool_calls?.[0]?.function;
    if (!call) return null;
    let args: Record<string, unknown> = {};
    try {
      args = JSON.parse(call.arguments || '{}');
    } catch {
      args = {};
    }
    return mapToolCallToPlan(call.name, args, `groq:${model}`);
  } finally {
    clearTimeout(timer);
  }
}

export const OPENROUTER_FREE_TOOL_MODELS = [
  'openrouter/free',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
] as const;

export async function planWithOpenRouter(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[],
  apiKey: string,
  model = 'openrouter/free'
): Promise<LlmPlannedAction | null> {
  const candidates = Array.from(
    new Set([model, ...OPENROUTER_FREE_TOOL_MODELS].filter(Boolean))
  );

  let lastErr: Error | null = null;

  for (const candidateModel of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://torus.workers.dev',
          'X-Title': 'Torus',
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: candidateModel,
          temperature: 0.1,
          tool_choice: 'auto',
          messages: [
            { role: 'system', content: buildSystemPrompt(skus, customers) },
            { role: 'user', content: transcript },
          ],
          tools: TOOL_DECLARATIONS.map((t) => ({
            type: 'function',
            function: t,
          })),
        }),
      });

      if (!res.ok) {
        lastErr = new Error(`OpenRouter (${candidateModel}) HTTP ${res.status}`);
        if ([400, 404, 429, 500, 502, 503, 504].includes(res.status)) {
          continue;
        }
        throw lastErr;
      }

      const json = (await res.json()) as {
        model?: string;
        choices?: Array<{
          message?: {
            tool_calls?: Array<{ function?: { name: string; arguments: string } }>;
          };
        }>;
      };
      const call = json.choices?.[0]?.message?.tool_calls?.[0]?.function;
      if (!call) continue;

      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(call.arguments || '{}');
      } catch {
        args = {};
      }
      const actualModel = json.model || candidateModel;
      return mapToolCallToPlan(call.name, args, `openrouter:${actualModel}`);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastErr) throw lastErr;
  return null;
}
