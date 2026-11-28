import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import type { DbAdapter } from '@torus/db';
import { handleBillingMcpRequest } from '@torus/mcp-billing';
import { handleInventoryMcpRequest } from '@torus/mcp-inventory';
import { handleRestockMcpRequest } from '@torus/mcp-restock';
import {
  roundMoney,
  type AiModeStatus,
  type BatchDeduction,
  type ConfidenceFlag,
  type KhataCustomer,
  type McpTraceEvent,
  type MorningBriefingPayload,
  type RestockOrderGroup,
  type RuntimeAiSettings,
  type SkuRecord,
  type Supplier,
  type TransactionLineItem,
  type TransactionRecord,
  type VoiceCommandResponse,
} from '@torus/shared';
import { BUNDLED_SAMPLE_BILLS, parseSupplierBill } from './ai/bill-ocr.js';
import { parseHinglishCommand } from './ai/hinglish-parser.js';
import { planWithGemini, planWithGroq, type LlmPlannedAction } from './ai/llm.js';
import { synthesizeWithBulbulV4Flash, transcribeWithSarvamDictate } from './ai/sarvam.js';
import { McpOrchestratorClient, type McpEndpointsConfig } from './mcp-client.js';
import { clearTraceHistory, getTraceHistory, subscribeTrace } from './trace-bus.js';

export interface AppFactoryOptions {
  getDb: () => DbAdapter;
  mcpConfig: McpEndpointsConfig;
  envSettings?: RuntimeAiSettings;
  proxyRemoteMcpEndpoints?: boolean;
}

// Runtime in-memory overrides set via Settings modal (non-persisted; headers also supported per-request for stateless Workers)
const runtimeOverrides: RuntimeAiSettings = {};

function resolveAiSettings(
  envSettings: RuntimeAiSettings | undefined,
  headers: Headers
): RuntimeAiSettings {
  const sarvamApiKey =
    headers.get('x-sarvam-key')?.trim() ||
    runtimeOverrides.sarvamApiKey ||
    envSettings?.sarvamApiKey ||
    '';
  const geminiApiKey =
    headers.get('x-gemini-key')?.trim() ||
    runtimeOverrides.geminiApiKey ||
    envSettings?.geminiApiKey ||
    '';
  const groqApiKey =
    headers.get('x-groq-key')?.trim() ||
    runtimeOverrides.groqApiKey ||
    envSettings?.groqApiKey ||
    '';
  return {
    sarvamApiKey: sarvamApiKey || undefined,
    geminiApiKey: geminiApiKey || undefined,
    groqApiKey: groqApiKey || undefined,
    geminiModel: runtimeOverrides.geminiModel || envSettings?.geminiModel || 'gemini-3.8-flash',
    groqModel: runtimeOverrides.groqModel || envSettings?.groqModel || 'llama-3.3-70b-versatile',
  };
}

function computeAiStatus(settings: RuntimeAiSettings): AiModeStatus {
  const hasSarvamKey = Boolean(settings.sarvamApiKey);
  const hasGeminiKey = Boolean(settings.geminiApiKey);
  const hasGroqKey = Boolean(settings.groqApiKey);
  const isLive = hasSarvamKey || hasGeminiKey || hasGroqKey;

  return {
    mode: isLive ? 'live_ai' : 'zero_key_demo',
    hasSarvamKey,
    hasGeminiKey,
    hasGroqKey,
    sttProvider: hasSarvamKey ? 'Sarvam Dictate (Custom Vocab)' : 'Browser Web Speech API',
    ttsProvider: hasSarvamKey ? 'Sarvam Bulbul v4 Flash' : 'Browser SpeechSynthesis',
    ocrProvider: hasSarvamKey ? 'Sarvam Extract OCR' : 'Zero-Key Demo Bill Parser',
    llmProvider: hasGeminiKey
      ? `${settings.geminiModel || 'gemini-3.8-flash'}${hasGroqKey ? ' + Groq Fallback' : ''}`
      : hasGroqKey
        ? `Groq ${settings.groqModel || 'llama-3.3-70b-versatile'}`
        : 'Deterministic Hinglish Parser',
  };
}

async function buildMorningBriefing(
  mcp: McpOrchestratorClient,
  traceId: string,
  mode: 'live_ai' | 'zero_key_demo',
  sarvamApiKey?: string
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

  const spokenScript = `Daily Store Briefing: ${expSummary} ${lowSummary} ${deadSummary} Total customer receivables stand at ₹${Math.round(totalKhata).toLocaleString('en-IN')}.`;

  let audioBase64: string | null = null;
  let ttsProvider: 'sarvam_bulbul_v4_flash' | 'browser_web_speech' = 'browser_web_speech';

  if (sarvamApiKey) {
    const tts = await synthesizeWithBulbulV4Flash(spokenScript, sarvamApiKey);
    audioBase64 = tts.audioBase64;
    ttsProvider = tts.provider;
  }

  return {
    briefing: {
      generated_at: new Date().toISOString(),
      greeting_hinglish: 'Daily Store Briefing',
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

export function createApp(options: AppFactoryOptions) {
  const app = new Hono();

  app.use('/api/*', cors());
  app.use('/mcp/*', cors());

  // --- Expose the 3 decoupled MCP Streamable HTTP endpoints directly ---
  const forwardOrHandleMcp = async (
    c: { req: { raw: Request } },
    remoteUrl: string | undefined,
    localHandler: (req: Request, db: DbAdapter) => Promise<Response>
  ): Promise<Response> => {
    if (options.proxyRemoteMcpEndpoints && remoteUrl) {
      const incoming = c.req.raw;
      const body =
        incoming.method !== 'GET' && incoming.method !== 'HEAD'
          ? await incoming.arrayBuffer()
          : undefined;
      return fetch(remoteUrl, {
        method: incoming.method,
        headers: {
          'content-type': incoming.headers.get('content-type') || 'application/json',
          accept: incoming.headers.get('accept') || 'application/json, text/event-stream',
        },
        body,
      });
    }
    const db = options.getDb();
    await db.ensureSeeded();
    return localHandler(c.req.raw, db);
  };

  app.all('/mcp/inventory', (c) =>
    forwardOrHandleMcp(c, options.mcpConfig.inventoryUrl, handleInventoryMcpRequest)
  );
  app.all('/mcp/billing', (c) =>
    forwardOrHandleMcp(c, options.mcpConfig.billingUrl, handleBillingMcpRequest)
  );
  app.all('/mcp/restock', (c) =>
    forwardOrHandleMcp(c, options.mcpConfig.restockUrl, handleRestockMcpRequest)
  );

  // --- Health & AI Settings ---
  app.get('/api/health', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    return c.json({
      status: 'ok',
      runtime: db.dialect === 'd1' ? 'cloudflare_workers_d1' : 'docker_node_sqlite_wal',
      ai: computeAiStatus(settings),
      mcpEndpoints: {
        inventory: '/mcp/inventory',
        billing: '/mcp/billing',
        restock: '/mcp/restock',
      },
    });
  });

  app.get('/api/settings', (c) => {
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    return c.json({
      ai: computeAiStatus(settings),
      geminiModel: settings.geminiModel,
      groqModel: settings.groqModel,
    });
  });

  app.post('/api/settings', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as RuntimeAiSettings;
    if (body.sarvamApiKey !== undefined) runtimeOverrides.sarvamApiKey = body.sarvamApiKey.trim();
    if (body.geminiApiKey !== undefined) runtimeOverrides.geminiApiKey = body.geminiApiKey.trim();
    if (body.groqApiKey !== undefined) runtimeOverrides.groqApiKey = body.groqApiKey.trim();
    if (body.geminiModel) runtimeOverrides.geminiModel = body.geminiModel.trim();
    if (body.groqModel) runtimeOverrides.groqModel = body.groqModel.trim();

    const resolved = resolveAiSettings(options.envSettings, c.req.raw.headers);
    return c.json({ ok: true, ai: computeAiStatus(resolved) });
  });

  // --- Glass Box MCP Trace SSE Stream & History ---
  app.get('/api/trace/history', (c) => {
    return c.json({ traces: getTraceHistory(60) });
  });

  app.get('/api/trace/stream', (c) => {
    return streamSSE(c, async (stream) => {
      await stream.writeSSE({
        event: 'init',
        data: JSON.stringify(getTraceHistory(40)),
      });

      const unsubscribe = subscribeTrace((evt) => {
        void stream.writeSSE({
          event: 'trace',
          data: JSON.stringify(evt),
        });
      });

      let active = true;
      stream.onAbort(() => {
        active = false;
        unsubscribe();
      });

      while (active) {
        await stream.sleep(20000);
        if (!active) break;
        await stream.writeSSE({
          event: 'ping',
          data: JSON.stringify({ ts: Date.now() }),
        });
      }
      unsubscribe();
    });
  });

  // --- Dashboard Snapshot (reads through decoupled MCP servers) ---
  app.get('/api/dashboard', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const silent = c.req.query('trace') === '1';

    // When silent (initial UI refresh), fetch cleanly via direct SQL to avoid flooding Glass Box trace drawer;
    // when ?trace=1, execute through MCP tools.
    if (silent) {
      const traceId = `dash_${Date.now()}`;
      const [inv, khata, tx, sup] = await Promise.all([
        mcp.callTool<{ skus: SkuRecord[] }>('inventory_mcp', 'list_inventory', {}, { traceId, mode: aiStatus.mode }),
        mcp.callTool<{ customers: KhataCustomer[]; total_outstanding: number }>(
          'billing_khata_mcp',
          'get_khata_ledger',
          {},
          { traceId, mode: aiStatus.mode }
        ),
        mcp.callTool<{ transactions: TransactionRecord[] }>(
          'billing_khata_mcp',
          'list_recent_transactions',
          { limit: 20 },
          { traceId, mode: aiStatus.mode }
        ),
        mcp.callTool<{ suppliers: Supplier[] }>('restock_mcp', 'list_suppliers', {}, { traceId, mode: aiStatus.mode }),
      ]);
      return c.json({
        ai: aiStatus,
        skus: inv.data.skus,
        customers: khata.data.customers,
        totalKhataOutstanding: khata.data.total_outstanding,
        transactions: tx.data.transactions,
        suppliers: sup.data.suppliers,
        sampleBills: BUNDLED_SAMPLE_BILLS,
        traces: getTraceHistory(40),
      });
    }

    // Fast read path without emitting noisy poll traces into Glass Box
    const rawSkus = await db.all<Record<string, unknown>>(`
      SELECT s.*, sup.name AS supplier_name
      FROM skus s
      LEFT JOIN suppliers sup ON sup.id = s.supplier_id
      ORDER BY s.id ASC
    `);
    const rawBatches = await db.all<Record<string, unknown>>(`
      SELECT * FROM inventory_batches
      WHERE qty_remaining > 0
      ORDER BY expiry_date ASC, received_at ASC, id ASC
    `);
    const rawCustomers = await db.all<Record<string, unknown>>(
      'SELECT * FROM khata_customers ORDER BY khata_balance DESC, id ASC'
    );
    const rawTx = await db.all<Record<string, unknown>>(`
      SELECT t.*, c.name AS customer_name
      FROM transactions t
      LEFT JOIN khata_customers c ON c.id = t.customer_id
      ORDER BY t.id DESC
      LIMIT 20
    `);
    const suppliers = await db.all<Supplier>('SELECT * FROM suppliers ORDER BY id ASC');

    const today = new Date();
    const todayMidnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    const batchMap = new Map<number, SkuRecord['batches']>();
    for (const b of rawBatches) {
      const expStr = String(b.expiry_date);
      const target = new Date(`${expStr.slice(0, 10)}T00:00:00Z`).getTime();
      const daysToExpiry = Math.round((target - todayMidnight) / 86400000);
      const skuId = Number(b.sku_id);
      const list = batchMap.get(skuId) ?? [];
      list.push({
        id: Number(b.id),
        sku_id: skuId,
        batch_code: String(b.batch_code),
        qty_remaining: Number(b.qty_remaining),
        qty_initial: Number(b.qty_initial),
        cost_price: Number(b.cost_price),
        received_at: String(b.received_at),
        expiry_date: expStr,
        source: String(b.source),
        notes: b.notes ? String(b.notes) : null,
        days_to_expiry: daysToExpiry,
      });
      batchMap.set(skuId, list);
    }

    const skus: SkuRecord[] = rawSkus.map((s) => {
      const id = Number(s.id);
      const batches = batchMap.get(id) ?? [];
      const totalStock = Math.round(batches.reduce((sum, b) => sum + b.qty_remaining, 0) * 1000) / 1000;
      const lastSold = s.last_sold_at ? String(s.last_sold_at) : null;
      const parsedLastSold = lastSold
        ? new Date(lastSold.includes('T') ? lastSold : `${lastSold.replace(' ', 'T')}Z`).getTime()
        : 0;
      const idleDays = parsedLastSold ? Math.floor((Date.now() - parsedLastSold) / 86400000) : 999;

      return {
        id,
        sku_code: String(s.sku_code),
        name: String(s.name),
        hinglish_aliases: (() => {
          try {
            return JSON.parse(String(s.hinglish_aliases));
          } catch {
            return [];
          }
        })(),
        category: String(s.category),
        base_unit: String(s.base_unit),
        selling_price: Number(s.selling_price),
        cost_price: Number(s.cost_price),
        reorder_point: Number(s.reorder_point),
        reorder_qty: Number(s.reorder_qty),
        default_shelf_life_days: Number(s.default_shelf_life_days),
        units_per_patta: s.units_per_patta !== null ? Number(s.units_per_patta) : null,
        units_per_peti: s.units_per_peti !== null ? Number(s.units_per_peti) : null,
        supplier_id: Number(s.supplier_id),
        supplier_name: s.supplier_name ? String(s.supplier_name) : undefined,
        last_sold_at: lastSold,
        total_stock: totalStock,
        is_low_stock: totalStock <= Number(s.reorder_point),
        is_dead_stock: totalStock > 0 && idleDays >= 30,
        has_expiring_tomorrow: batches.some((b) => (b.days_to_expiry ?? 99) <= 1),
        batches,
      };
    });

    const customers: KhataCustomer[] = rawCustomers.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      aliases: (() => {
        try {
          return JSON.parse(String(r.aliases));
        } catch {
          return [];
        }
      })(),
      phone: String(r.phone),
      address: String(r.address),
      khata_balance: roundMoney(Number(r.khata_balance)),
      credit_limit: roundMoney(Number(r.credit_limit)),
      last_transaction_at: r.last_transaction_at ? String(r.last_transaction_at) : null,
    }));

    const transactions: TransactionRecord[] = rawTx.map((r) => ({
      id: Number(r.id),
      tx_type: String(r.tx_type) as TransactionRecord['tx_type'],
      customer_id: r.customer_id !== null ? Number(r.customer_id) : null,
      customer_name: r.customer_name ? String(r.customer_name) : null,
      total_amount: roundMoney(Number(r.total_amount)),
      transcript: r.transcript ? String(r.transcript) : null,
      summary: String(r.summary),
      items: (() => {
        try {
          return JSON.parse(String(r.items_json));
        } catch {
          return [];
        }
      })(),
      confidence_flags: (() => {
        try {
          return JSON.parse(String(r.confidence_flags_json));
        } catch {
          return [];
        }
      })(),
      undone: Boolean(r.undone),
      created_at: String(r.created_at),
    }));

    return c.json({
      ai: aiStatus,
      skus,
      customers,
      totalKhataOutstanding: roundMoney(customers.reduce((s, x) => s + x.khata_balance, 0)),
      transactions,
      suppliers,
      sampleBills: BUNDLED_SAMPLE_BILLS,
      traces: getTraceHistory(40),
    });
  });

  // --- Core Voice / Hinglish Command Orchestrator ---
  app.post('/api/voice/command', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const traces: McpTraceEvent[] = [];

    const body = (await c.req.json().catch(() => ({}))) as {
      transcript?: string;
      audioBase64?: string;
      mimeType?: string;
    };

    // Fetch live SKU + customer catalog via MCP so vocabulary & matching are always 100% live
    const [invCatalog, khataCatalog] = await Promise.all([
      mcp.callTool<{ skus: SkuRecord[] }>('inventory_mcp', 'list_inventory', {}, { traceId, mode: aiStatus.mode }),
      mcp.callTool<{ customers: KhataCustomer[] }>(
        'billing_khata_mcp',
        'get_khata_ledger',
        {},
        { traceId, mode: aiStatus.mode }
      ),
    ]);
    traces.push(invCatalog.trace, khataCatalog.trace);

    const skus = invCatalog.data.skus ?? [];
    const customers = khataCatalog.data.customers ?? [];

    let transcript = (body.transcript || '').trim();
    let providerUsed = aiStatus.llmProvider;

    // Live AI STT: Sarvam Dictate with dynamic custom vocabulary from SQLite SKUs & Khata customers
    if (!transcript && body.audioBase64 && settings.sarvamApiKey) {
      const vocab = [
        ...skus.map((s) => s.name),
        ...skus.flatMap((s) => s.hinglish_aliases),
        ...customers.map((cu) => cu.name),
      ];
      const stt = await transcribeWithSarvamDictate(
        body.audioBase64,
        body.mimeType || 'audio/webm',
        vocab,
        settings.sarvamApiKey
      );
      transcript = stt.transcript;
      providerUsed = `Sarvam Dictate (${stt.vocabularyInjectedCount} vocab terms) + ${providerUsed}`;
    }

    if (!transcript) {
      return c.json({ error: 'No voice transcript or audio provided.' }, 400);
    }

    // Dual-Mode Planning: Try Gemini 3.8 Flash -> Groq Fallback in Live AI Mode, otherwise deterministic Hinglish parser
    let llmPlan: LlmPlannedAction | null = null;
    if (settings.geminiApiKey) {
      try {
        llmPlan = await planWithGemini(
          transcript,
          skus,
          customers,
          settings.geminiApiKey,
          settings.geminiModel
        );
        if (llmPlan) providerUsed = llmPlan.provider;
      } catch {
        // Fallback to Groq if available
      }
    }
    if (!llmPlan && settings.groqApiKey) {
      try {
        llmPlan = await planWithGroq(
          transcript,
          skus,
          customers,
          settings.groqApiKey,
          settings.groqModel
        );
        if (llmPlan) providerUsed = llmPlan.provider;
      } catch {
        // Fall through to deterministic Hinglish parser
      }
    }

    const deterministic = parseHinglishCommand(transcript, skus, customers);
    const effectiveIntent = llmPlan?.intent ?? deterministic.intent;
    const modeUsed: 'live_ai' | 'zero_key_demo' = llmPlan ? 'live_ai' : 'zero_key_demo';
    if (!llmPlan) providerUsed = 'Deterministic Hinglish Parser (Zero-Key)';

    // --- Intent 1: Undo Last Entry ---
    if (effectiveIntent === 'undo') {
      const undoRes = await mcp.callTool<{
        undone: boolean;
        transaction_id?: number;
        reverted_summary?: string;
        reverted_amount?: number;
        restored_batches?: BatchDeduction[];
      }>('billing_khata_mcp', 'undo_last_transaction', {}, { traceId, mode: modeUsed });
      traces.push(undoRes.trace);

      const response: VoiceCommandResponse = {
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'undo',
        headline: undoRes.data.undone
          ? `Entry #${undoRes.data.transaction_id} Rolled Back`
          : 'Nothing to Undo',
        spokenReply: undoRes.data.undone
          ? `Last entry undo kar diya gaya hai. ${undoRes.data.reverted_summary || ''} wapas restore ho gaya.`
          : 'Koi bhi active entry undo karne ke liye nahi mili.',
        confirmationCard: {
          title: undoRes.data.undone ? 'Undo Complete — Stock & Khata Restored' : 'No Active Entry Found',
          subtitle: undoRes.data.reverted_summary || 'All previous transactions are already reverted.',
          totalAmount: undoRes.data.reverted_amount,
          confidenceFlags: [],
          canUndo: false,
        },
        traces,
      };
      return c.json(response);
    }

    // --- Intent 2: Morning Galla Briefing ---
    if (effectiveIntent === 'briefing') {
      const { briefing, traces: bTraces } = await buildMorningBriefing(
        mcp,
        traceId,
        modeUsed,
        settings.sarvamApiKey
      );
      traces.push(...bTraces);

      const response: VoiceCommandResponse = {
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'briefing',
        headline: 'Morning Galla Briefing Ready',
        spokenReply: briefing.spoken_script,
        briefing,
        traces,
      };
      return c.json(response);
    }

    // --- Intent 3: 1-Command WhatsApp Restock ---
    if (effectiveIntent === 'restock') {
      const restockRes = await mcp.callTool<{ groups: RestockOrderGroup[] }>(
        'restock_mcp',
        'generate_whatsapp_restock_orders',
        {},
        { traceId, mode: modeUsed }
      );
      traces.push(restockRes.trace);
      const groups = restockRes.data.groups ?? [];

      const response: VoiceCommandResponse = {
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'restock',
        headline: `${groups.length} Supplier WhatsApp Order(s) Ready`,
        spokenReply:
          groups.length > 0
            ? `${groups.length} suppliers ke liye WhatsApp restock messages taiyaar hain: ${groups.map((g) => g.supplier_name).join(', ')}.`
            : 'Abhi koi bhi item low stock mein nahi hai.',
        restockGroups: groups,
        traces,
      };
      return c.json(response);
    }

    // --- Intent 4: Khata Payment ---
    if (effectiveIntent === 'khata_payment') {
      const customerQuery = llmPlan?.customerName || deterministic.customer?.name || '';
      const amount = llmPlan?.paymentAmount || deterministic.paymentAmount || 0;
      const payRes = await mcp.callTool<{
        transaction_id: number;
        customer: KhataCustomer;
        amount_paid: number;
        new_balance: number;
      }>(
        'billing_khata_mcp',
        'record_khata_payment',
        { customer_query: customerQuery, amount, transcript },
        { traceId, mode: modeUsed }
      );
      traces.push(payRes.trace);

      const response: VoiceCommandResponse = {
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'khata_payment',
        headline: `₹${payRes.data.amount_paid} Received from ${payRes.data.customer.name}`,
        spokenReply: `${payRes.data.customer.name} ke khate mein ₹${payRes.data.amount_paid} jama ho gaye. Naya baaki ₹${payRes.data.new_balance} hai.`,
        confirmationCard: {
          title: `Khata Payment Recorded — ${payRes.data.customer.name}`,
          subtitle: `New Khata Balance: ₹${payRes.data.new_balance}`,
          totalAmount: payRes.data.amount_paid,
          paymentMode: 'Khata Payment',
          customerName: payRes.data.customer.name,
          confidenceFlags: deterministic.confidenceFlags,
          canUndo: true,
          transactionId: payRes.data.transaction_id,
        },
        traces,
      };
      return c.json(response);
    }

    // --- Intent 4.5: Natural Language Store Queries (Stock / Batches / Khata Balances) ---
    if (effectiveIntent === 'query') {
      const qKind = llmPlan?.queryKind ?? deterministic.queryKind ?? 'sku_lookup';
      const qTarget = llmPlan?.queryTarget ?? deterministic.queryTarget;

      if (qKind === 'khata_lookup') {
        const khataRes = await mcp.callTool<{
          customers: KhataCustomer[];
          matched_customer: KhataCustomer | null;
          total_outstanding: number;
        }>(
          'billing_khata_mcp',
          'get_khata_ledger',
          qTarget ? { customer_query: qTarget } : {},
          { traceId, mode: modeUsed }
        );
        traces.push(khataRes.trace);
        const matched = khataRes.data.matched_customer;
        const list = khataRes.data.customers ?? [];
        const total = Number(khataRes.data.total_outstanding ?? 0);

        const reply = matched
          ? `${matched.name} ka current Khata balance ₹${matched.khata_balance.toLocaleString('en-IN')} hai (credit limit ₹${matched.credit_limit.toLocaleString('en-IN')}).`
          : `Total Khata outstanding ₹${total.toLocaleString('en-IN')} hai across ${list.length} customers. Sabse zyada ${list[0]?.name || 'customer'} (₹${list[0]?.khata_balance ?? 0}) ka baaki hai.`;

        return c.json<VoiceCommandResponse>({
          traceId,
          mode: modeUsed,
          providerUsed,
          transcript,
          intent: 'query',
          headline: matched ? `${matched.name} · ₹${matched.khata_balance}` : `Total Khata · ₹${total}`,
          spokenReply: reply,
          queryData: {
            kind: 'khata_lookup',
            customers: list,
            totalOutstanding: total,
          },
          traces,
        });
      }

      const lookupQuery = qTarget || transcript;
      const skuRes = await mcp.callTool<{
        matches: Array<{ sku: SkuRecord; score: number }>;
      }>('inventory_mcp', 'lookup_sku', { query: lookupQuery, limit: 4 }, { traceId, mode: modeUsed });
      traces.push(skuRes.trace);
      const matchedSkus = (skuRes.data.matches ?? []).map((m) => m.sku);
      const top = matchedSkus[0];

      const reply = top
        ? `${top.name}: ${top.total_stock} ${top.base_unit} stock mein hai (MRP ₹${top.selling_price}). ${
            top.batches.length > 0
              ? `Batches: ${top.batches.map((b) => `${b.batch_code} (${b.qty_remaining}, exp ${b.expiry_date})`).join(', ')}.`
              : 'Filhaal out of stock hai.'
          }`
        : `Matching items nahi mile. Store mein total ${skus.length} SKUs tracked hain — ${skus.filter((s) => s.is_low_stock).length} low stock aur ${skus.filter((s) => s.has_expiring_tomorrow).length} kal expire ho rahe hain.`;

      return c.json<VoiceCommandResponse>({
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'query',
        headline: top ? `${top.name} · ${top.total_stock} ${top.base_unit}` : 'Inventory Snapshot',
        spokenReply: reply,
        queryData: {
          kind: 'sku_lookup',
          skus: matchedSkus.length > 0 ? matchedSkus : skus.filter((s) => s.is_low_stock).slice(0, 5),
        },
        traces,
      });
    }

    // --- Intent 5: Voice Billing & FEFO / Override Stock Deduction ---
    if (effectiveIntent === 'sale') {
      const plannedItems = llmPlan?.items?.length
        ? llmPlan.items.map((it) => ({
            sku_id: undefined as number | undefined,
            sku_query: it.sku_query,
            quantity: it.quantity,
            unit: it.unit,
            prefer_newest_batch: Boolean(it.prefer_newest_batch),
          }))
        : deterministic.items.map((it) => ({
            sku_id: it.sku.id,
            sku_query: it.sku.name,
            quantity: it.rawQty,
            unit: it.rawUnit,
            prefer_newest_batch: it.preferNewestBatch,
          }));

      const confidenceFlags: ConfidenceFlag[] = [...deterministic.confidenceFlags];
      if (llmPlan?.amberNotes?.length) {
        for (const note of llmPlan.amberNotes) {
          confidenceFlags.push({
            field: 'llm_flag',
            label: 'AI Review Flag',
            value: note,
            reason: 'Flagged by live tool-calling orchestrator',
            severity: 'amber',
            confidence: 0.8,
          });
        }
      }

      const lineItems: TransactionLineItem[] = [];
      const fefoNotes: string[] = [];

      for (const item of plannedItems) {
        const dedRes = await mcp.callTool<{
          sku_id: number;
          sku_name: string;
          raw_qty: number;
          raw_unit: string;
          actual_deducted: number;
          shortfall: number;
          base_unit: string;
          unit_price: number;
          line_total: number;
          strategy: 'FEFO' | 'NEWEST_OVERRIDE';
          unit_conversion: { explanation: string; amberFlag?: string };
          batch_deductions: BatchDeduction[];
        }>(
          'inventory_mcp',
          'deduct_stock_fefo',
          {
            ...(item.sku_id ? { sku_id: item.sku_id } : { sku_query: item.sku_query }),
            quantity: item.quantity,
            unit: item.unit,
            prefer_newest_batch: item.prefer_newest_batch,
          },
          { traceId, mode: modeUsed }
        );
        traces.push(dedRes.trace);

        const d = dedRes.data;
        if (d.unit_conversion?.amberFlag) {
          confidenceFlags.push({
            field: `unit_conv_${d.sku_id}`,
            label: 'Unit Conversion Assumed',
            value: d.unit_conversion.explanation,
            reason: d.unit_conversion.amberFlag,
            severity: 'amber',
            confidence: 0.76,
          });
        }
        if (d.shortfall > 0) {
          confidenceFlags.push({
            field: `stock_${d.sku_id}`,
            label: 'Partial Stock Deduction',
            value: `Short by ${d.shortfall} ${d.base_unit}`,
            reason: `Only ${d.actual_deducted} ${d.base_unit} available in inventory`,
            severity: 'amber',
            confidence: 0.65,
          });
        }

        const batchStr = d.batch_deductions
          .map((b) => `${b.batch_code} (exp ${b.expiry_date})`)
          .join(' + ');
        fefoNotes.push(`${d.sku_name.split(' ').slice(0, 2).join(' ')}: ${d.strategy} → ${batchStr}`);

        lineItems.push({
          sku_id: d.sku_id,
          sku_name: d.sku_name,
          raw_qty: d.raw_qty,
          raw_unit: d.raw_unit,
          qty: d.actual_deducted,
          unit: d.base_unit,
          unit_price: d.unit_price,
          line_total: d.line_total,
          prefer_newest_batch: item.prefer_newest_batch,
          batch_deductions: d.batch_deductions,
        });
      }

      const paymentMode = llmPlan?.paymentMode ?? deterministic.paymentMode;
      const customerName = llmPlan?.customerName ?? deterministic.customer?.name ?? null;
      const customerId =
        customers.find(
          (cu) =>
            customerName &&
            (cu.name.toLowerCase() === customerName.toLowerCase() ||
              cu.aliases.some((a) => a.toLowerCase() === customerName.toLowerCase()))
        )?.id ?? deterministic.customer?.id ?? null;

      const summary = `Sold ${lineItems
        .map((li) => `${li.qty} ${li.unit} ${li.sku_name.split(' ').slice(0, 3).join(' ')}`)
        .join(' + ')}${customerName && paymentMode === 'sale_khata' ? ` to ${customerName} (Khata)` : paymentMode === 'sale_upi' ? ' (UPI)' : ' (Cash)'}`;

      const billRes = await mcp.callTool<{
        transaction: TransactionRecord;
        customer_updated: KhataCustomer | null;
      }>(
        'billing_khata_mcp',
        'create_bill_entry',
        {
          tx_type: paymentMode,
          customer_id: customerId,
          customer_name: customerName,
          transcript,
          summary,
          items: lineItems as unknown as Array<Record<string, unknown>>,
          confidence_flags: confidenceFlags as unknown as Array<Record<string, unknown>>,
        },
        { traceId, mode: modeUsed }
      );
      traces.push(billRes.trace);

      const tx = billRes.data.transaction;
      const paymentLabel =
        paymentMode === 'sale_khata'
          ? `Khata — ${tx.customer_name || customerName || 'Customer'}`
          : paymentMode === 'sale_upi'
            ? 'UPI Paid'
            : 'Cash Sale';

      const response: VoiceCommandResponse = {
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'sale',
        headline: `₹${tx.total_amount} Billed (${paymentLabel})`,
        spokenReply: `Done! ${summary}. Total ₹${tx.total_amount}. Galat ho toh "last entry undo kar do" bolein.`,
        transaction: tx,
        confirmationCard: {
          title: `₹${tx.total_amount} · ${paymentLabel}`,
          subtitle: summary,
          totalAmount: tx.total_amount,
          paymentMode: paymentLabel,
          customerName: tx.customer_name ?? customerName,
          items: lineItems,
          confidenceFlags,
          canUndo: true,
          transactionId: tx.id,
          selfCorrectionApplied: llmPlan?.selfCorrectionNote ?? deterministic.selfCorrectionApplied,
          fefoNote: fefoNotes.join(' | '),
        },
        traces,
      };
      return c.json(response);
    }

    return c.json<VoiceCommandResponse>({
      traceId,
      mode: modeUsed,
      providerUsed,
      transcript,
      intent: 'unknown',
      headline: 'Command Not Recognized',
      spokenReply:
        'Samajh nahi aaya. Try saying: "Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do" or "Aaj kya dhyan rakhna hai?"',
      traces,
    });
  });

  // --- Direct Undo Endpoint (for 1-tap Undo button on Confirmation Card) ---
  app.post('/api/transactions/undo', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `undo_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as { transactionId?: number };

    const res = await mcp.callTool(
      'billing_khata_mcp',
      'undo_last_transaction',
      body.transactionId ? { transaction_id: body.transactionId } : {},
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, data: res.data, summary: res.summary, trace: res.trace });
  });

  // --- Morning Galla Briefing ---
  app.post('/api/briefing/morning', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `brief_${Date.now()}`;

    const result = await buildMorningBriefing(mcp, traceId, aiStatus.mode, settings.sarvamApiKey);
    return c.json(result);
  });

  // --- TTS Endpoint (Bulbul v4 Flash in Live Mode / Web Speech fallback info) ---
  app.post('/api/voice/tts', async (c) => {
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const body = (await c.req.json().catch(() => ({}))) as { text?: string };
    const text = (body.text || '').trim();
    if (!text) return c.json({ error: 'Missing text' }, 400);

    if (settings.sarvamApiKey) {
      const tts = await synthesizeWithBulbulV4Flash(text, settings.sarvamApiKey);
      return c.json(tts);
    }
    return c.json({
      audioBase64: null,
      provider: 'browser_web_speech',
    });
  });

  // --- Supplier Bill Camera / Upload OCR ---
  app.post('/api/bill/ocr', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `ocr_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      sampleId?: string;
      imageBase64?: string;
      mimeType?: string;
      filename?: string;
    };

    const inv = await mcp.callTool<{ skus: SkuRecord[] }>(
      'inventory_mcp',
      'list_inventory',
      {},
      { traceId, mode: aiStatus.mode }
    );

    const parsed = await parseSupplierBill({
      sampleId: body.sampleId,
      imageBase64: body.imageBase64,
      mimeType: body.mimeType,
      filename: body.filename,
      skus: inv.data.skus ?? [],
      sarvamApiKey: settings.sarvamApiKey,
    });

    return c.json({ parsed, trace: inv.trace });
  });

  app.post('/api/bill/commit', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `ingest_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      supplier_id: number;
      invoice_no: string;
      items: Array<{
        sku_id: number;
        qty: number;
        unit_cost: number;
        expiry_date?: string;
        notes?: string;
      }>;
    };

    const res = await mcp.callTool(
      'inventory_mcp',
      'ingest_supplier_bill_batches',
      {
        supplier_id: Number(body.supplier_id || 1),
        invoice_no: String(body.invoice_no || `INV-${Date.now()}`),
        items: body.items ?? [],
      },
      { traceId, mode: aiStatus.mode }
    );

    return c.json({ ok: true, data: res.data, summary: res.summary, trace: res.trace });
  });

  // --- 1-Command WhatsApp Restock Generator ---
  app.post('/api/restock/generate', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `restock_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as { supplier_id?: number; shop_name?: string };
    const res = await mcp.callTool<{ groups: RestockOrderGroup[] }>(
      'restock_mcp',
      'generate_whatsapp_restock_orders',
      {
        ...(body.supplier_id ? { supplier_id: body.supplier_id } : {}),
        ...(body.shop_name ? { shop_name: body.shop_name } : {}),
      },
      { traceId, mode: aiStatus.mode }
    );

    return c.json({ ok: true, groups: res.data.groups ?? [], summary: res.summary, trace: res.trace });
  });

  // --- CRM & Khata Endpoints ---
  app.post('/api/crm/payment', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `crm_pay_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      customer_name?: string;
      amount?: number;
      note?: string;
    };
    const customerName = String(body.customer_name || '').trim();
    const amount = Number(body.amount || 0);
    if (!customerName || amount <= 0) {
      return c.json({ error: 'Valid customer_name and positive amount required.' }, 400);
    }

    const res = await mcp.callTool(
      'billing_khata_mcp',
      'record_khata_payment',
      {
        customer_query: customerName,
        amount,
        transcript: body.note || `CRM Payment: ₹${amount} received from ${customerName}`,
      },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, data: res.data, summary: res.summary, trace: res.trace });
  });

  app.post('/api/crm/customers', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string;
      address?: string;
      credit_limit?: number;
    };
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim() || '+919800000000';
    const address = String(body.address || '').trim() || 'Local Area';
    const creditLimit = Math.max(500, Number(body.credit_limit || 3000));
    if (!name) {
      return c.json({ error: 'Customer name is required.' }, 400);
    }

    const aliases = Array.from(
      new Set([name.toLowerCase(), name.toLowerCase().split(/\s+/)[0]].filter((s) => s.length >= 2))
    );
    const res = await db.run(
      `INSERT INTO khata_customers (name, aliases, phone, address, khata_balance, credit_limit)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [name, JSON.stringify(aliases), phone, address, creditLimit]
    );
    return c.json({
      ok: true,
      customer: {
        id: res.lastInsertRowid,
        name,
        aliases,
        phone,
        address,
        khata_balance: 0,
        credit_limit: creditLimit,
        last_transaction_at: null,
      },
    });
  });

  // --- One-Click Reset Demo Data ---
  app.post('/api/demo/reset', async (c) => {
    const db = options.getDb();
    await db.resetDemoData();
    clearTraceHistory();
    return c.json({
      ok: true,
      message: 'Demo SQLite database reset with 20 Kirana SKUs, multi-batch perishables, dead stock, suppliers, and Khata accounts.',
    });
  });

  return app;
}
