import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import type { DbAdapter } from '@torus/db';
import { handleBillingMcpRequest } from '@torus/mcp-billing';
import { handleInventoryMcpRequest } from '@torus/mcp-inventory';
import { handleRestockMcpRequest } from '@torus/mcp-restock';
import {
  addDaysIso,
  extractInclusiveGst,
  resolveGstForProduct,
  roundMoney,
  roundQty,
  type AiModeStatus,
  type BatchDeduction,
  type ConfidenceFlag,
  type CrmDeal,
  type InvoiceRecord,
  type KhataCustomer,
  type McpServerName,
  type McpTraceEvent,
  type MorningBriefingPayload,
  type RestockOrderGroup,
  type RuntimeAiSettings,
  type SalesOrderLine,
  type SalesOrderRecord,
  type ShopProfile,
  type SkuRecord,
  type StockMoveRecord,
  type Supplier,
  type SystemTopologySnapshot,
  type TransactionLineItem,
  type TransactionRecord,
  type VoiceCommandResponse,
} from '@torus/shared';
import { BUNDLED_SAMPLE_BILLS, parseSupplierBill } from './ai/bill-ocr.js';
import { parseHinglishCommand } from './ai/hinglish-parser.js';
import {
  planWithGemini,
  planWithGroq,
  planWithOpenRouter,
  type LlmPlannedAction,
} from './ai/llm.js';
import { synthesizeWithBulbulV4Flash, transcribeWithSarvamDictate } from './ai/sarvam.js';
import { McpOrchestratorClient, type McpEndpointsConfig } from './mcp-client.js';
import { clearTraceHistory, getTraceHistory, subscribeTrace } from './trace-bus.js';
import { loadCctvSnapshot, runCctvScan, setCctvAlertStatus } from './addons/cctv.js';
import { addEmployee, loadFridges, loadStaff, punchEmployee, readFridgeSensors, setFridgeDoor } from './addons/shop-ops.js';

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
  const openrouterApiKey =
    headers.get('x-openrouter-key')?.trim() ||
    runtimeOverrides.openrouterApiKey ||
    envSettings?.openrouterApiKey ||
    '';
  const preferredHeader = headers.get('x-preferred-provider')?.trim() as
    | RuntimeAiSettings['preferredProvider']
    | undefined;
  return {
    sarvamApiKey: sarvamApiKey || undefined,
    geminiApiKey: geminiApiKey || undefined,
    groqApiKey: groqApiKey || undefined,
    openrouterApiKey: openrouterApiKey || undefined,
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
      preferredHeader || runtimeOverrides.preferredProvider || envSettings?.preferredProvider || 'auto',
  };
}

function computeAiStatus(settings: RuntimeAiSettings): AiModeStatus {
  const hasSarvamKey = Boolean(settings.sarvamApiKey);
  const hasGeminiKey = Boolean(settings.geminiApiKey);
  const hasGroqKey = Boolean(settings.groqApiKey);
  const hasOpenRouterKey = Boolean(settings.openrouterApiKey);
  const isLive = hasSarvamKey || hasGeminiKey || hasGroqKey || hasOpenRouterKey;

  let llmProvider = 'Built-in Fast Engine';
  if (settings.preferredProvider === 'openrouter' && hasOpenRouterKey) {
    llmProvider = `OpenRouter (${settings.openrouterModel || 'openrouter/free'})`;
  } else if (settings.preferredProvider === 'groq' && hasGroqKey) {
    llmProvider = `Groq ${settings.groqModel || 'llama-3.3-70b-versatile'}`;
  } else if (hasGeminiKey) {
    llmProvider = `${settings.geminiModel || 'gemini-3.8-flash'}${
      hasOpenRouterKey ? ' + OpenRouter' : hasGroqKey ? ' + Groq' : ''
    }`;
  } else if (hasOpenRouterKey) {
    llmProvider = `OpenRouter (${settings.openrouterModel || 'openrouter/free'})`;
  } else if (hasGroqKey) {
    llmProvider = `Groq ${settings.groqModel || 'llama-3.3-70b-versatile'}`;
  }

  return {
    mode: isLive ? 'live_ai' : 'zero_key_demo',
    hasSarvamKey,
    hasGeminiKey,
    hasGroqKey,
    hasOpenRouterKey,
    sttProvider: hasSarvamKey ? 'Sarvam Dictate (Custom Vocab)' : 'Browser Web Speech API',
    ttsProvider: hasSarvamKey ? 'Sarvam Bulbul v4 Flash' : 'Browser SpeechSynthesis',
    ocrProvider: hasSarvamKey ? 'Sarvam Extract OCR' : 'Demo Bill Parser',
    llmProvider,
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

async function loadShopProfile(db: DbAdapter): Promise<ShopProfile> {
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

export function createApp(options: AppFactoryOptions) {
  const app = new Hono();

  app.onError((err, c) => {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message || 'Internal server error' }, 500);
  });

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
      openrouterModel: settings.openrouterModel,
      preferredProvider: settings.preferredProvider,
    });
  });

  app.post('/api/settings', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as RuntimeAiSettings;
    if (body.sarvamApiKey !== undefined) runtimeOverrides.sarvamApiKey = body.sarvamApiKey.trim();
    if (body.geminiApiKey !== undefined) runtimeOverrides.geminiApiKey = body.geminiApiKey.trim();
    if (body.groqApiKey !== undefined) runtimeOverrides.groqApiKey = body.groqApiKey.trim();
    if (body.openrouterApiKey !== undefined) {
      runtimeOverrides.openrouterApiKey = body.openrouterApiKey.trim();
    }
    if (body.geminiModel) runtimeOverrides.geminiModel = body.geminiModel.trim();
    if (body.groqModel) runtimeOverrides.groqModel = body.groqModel.trim();
    if (body.openrouterModel) runtimeOverrides.openrouterModel = body.openrouterModel.trim();
    if (body.preferredProvider) runtimeOverrides.preferredProvider = body.preferredProvider;

    const resolved = resolveAiSettings(options.envSettings, c.req.raw.headers);
    return c.json({ ok: true, ai: computeAiStatus(resolved) });
  });

  // --- Store & GST Tax Profile Settings (persisted in SQLite / D1) ---
  app.get('/api/shop-profile', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const profile = await loadShopProfile(db);
    return c.json({ ok: true, shopProfile: profile });
  });

  app.post('/api/shop-profile', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as Partial<ShopProfile>;
    const shopName = String(body.shopName || 'Torus Retail Mart').trim() || 'Torus Retail Mart';
    const gstin = String(body.gstin || '').trim().toUpperCase();
    const address = String(body.address || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim();
    const stateName = String(body.stateName || 'Maharashtra (27)').trim();

    await db.run(
      `INSERT INTO shop_profile (id, shop_name, gstin, address, phone, email, state_name, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(id) DO UPDATE SET
         shop_name = excluded.shop_name,
         gstin = excluded.gstin,
         address = excluded.address,
         phone = excluded.phone,
         email = excluded.email,
         state_name = excluded.state_name,
         updated_at = datetime('now')`,
      [shopName, gstin, address, phone, email, stateName]
    );

    const shopProfile: ShopProfile = { shopName, gstin, address, phone, email, stateName };
    return c.json({ ok: true, shopProfile });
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

      const gstMeta = resolveGstForProduct(String(s.category), String(s.name));
      const hasCustomHsn = Boolean(s.hsn_code && String(s.hsn_code).trim().length > 0);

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
        gst_rate:
          hasCustomHsn && s.gst_rate !== undefined && s.gst_rate !== null
            ? Number(s.gst_rate)
            : gstMeta.gst_rate,
        hsn_code: hasCustomHsn ? String(s.hsn_code) : gstMeta.hsn_code,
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
      phone: String(r.phone || ''),
      email: String(r.email || ''),
      address: String(r.address || ''),
      gstin: String(r.gstin || ''),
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

    const deals = await db.all<CrmDeal>('SELECT * FROM crm_deals ORDER BY id DESC');
    const rawSalesOrders = await db.all<Record<string, unknown>>(
      'SELECT * FROM sales_orders ORDER BY id DESC'
    );
    const rawInvoices = await db.all<Record<string, unknown>>(
      'SELECT * FROM invoices ORDER BY id DESC'
    );
    const stockMoves = await db.all<StockMoveRecord>(
      'SELECT * FROM stock_moves ORDER BY id DESC LIMIT 40'
    );

    const salesOrders: SalesOrderRecord[] = rawSalesOrders.map((r) => ({
      id: Number(r.id),
      order_number: String(r.order_number),
      customer_id: r.customer_id !== null ? Number(r.customer_id) : null,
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
    }));

    const invoices: InvoiceRecord[] = rawInvoices.map((r) => ({
      id: Number(r.id),
      invoice_number: String(r.invoice_number),
      sales_order_id: r.sales_order_id !== null ? Number(r.sales_order_id) : null,
      customer_id: r.customer_id !== null ? Number(r.customer_id) : null,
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
    }));

    const shopProfile = await loadShopProfile(db);

    return c.json({
      ai: aiStatus,
      shopProfile,
      skus,
      customers,
      totalKhataOutstanding: roundMoney(customers.reduce((s, x) => s + x.khata_balance, 0)),
      transactions,
      suppliers,
      deals,
      salesOrders,
      invoices,
      stockMoves,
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
      try {
        const stt = await transcribeWithSarvamDictate(
          body.audioBase64,
          body.mimeType || 'audio/webm',
          vocab,
          settings.sarvamApiKey
        );
        transcript = stt.transcript;
        providerUsed = `Sarvam Dictate (${stt.vocabularyInjectedCount} vocab) + ${providerUsed}`;
      } catch (err) {
        return c.json(
          { error: err instanceof Error ? err.message : 'Sarvam STT transcription failed' },
          502
        );
      }
    }

    if (!transcript) {
      return c.json({ error: 'No voice transcript or audio provided.' }, 400);
    }

    // Dual-Mode Planning: respects preferredProvider, with automatic fallback across OpenRouter / Gemini / Groq / Built-in Fast
    let llmPlan: LlmPlannedAction | null = null;
    const providerOrder: Array<'openrouter' | 'gemini' | 'groq'> =
      settings.preferredProvider === 'openrouter'
        ? ['openrouter', 'gemini', 'groq']
        : settings.preferredProvider === 'groq'
          ? ['groq', 'openrouter', 'gemini']
          : ['gemini', 'openrouter', 'groq'];

    for (const provider of providerOrder) {
      if (llmPlan) break;
      if (provider === 'openrouter' && settings.openrouterApiKey) {
        try {
          llmPlan = await planWithOpenRouter(
            transcript,
            skus,
            customers,
            settings.openrouterApiKey,
            settings.openrouterModel
          );
          if (llmPlan) providerUsed = llmPlan.provider;
        } catch {
          // Try next provider
        }
      } else if (provider === 'gemini' && settings.geminiApiKey) {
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
          // Try next provider
        }
      } else if (provider === 'groq' && settings.groqApiKey) {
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
          // Try next provider
        }
      }
    }

    const deterministic = parseHinglishCommand(transcript, skus, customers);
    // If an LLM replies with plain text chat for an explicit add-customer command, prefer deterministic create_customer
    const effectiveIntent =
      llmPlan?.intent === 'chat' && deterministic.intent === 'create_customer'
        ? 'create_customer'
        : (llmPlan?.intent ?? deterministic.intent);
    const modeUsed: 'live_ai' | 'zero_key_demo' = llmPlan ? 'live_ai' : 'zero_key_demo';
    if (!llmPlan) providerUsed = 'Torus Fast';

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

    // --- Intent 4.2: Create New Customer via MCP ---
    if (effectiveIntent === 'create_customer') {
      const name = (llmPlan?.customerName || deterministic.newCustomer?.name || '').trim();
      const phone = llmPlan?.customerPhone ?? deterministic.newCustomer?.phone;
      const email = llmPlan?.customerEmail ?? deterministic.newCustomer?.email;
      const address = llmPlan?.customerAddress ?? deterministic.newCustomer?.address;
      const gstin = llmPlan?.customerGstin ?? deterministic.newCustomer?.gstin;
      const creditLimit =
        llmPlan?.customerCreditLimit ?? deterministic.newCustomer?.credit_limit;
      const openingBalance =
        llmPlan?.openingBalance ?? deterministic.newCustomer?.opening_balance;

      if (name) {
        const custRes = await mcp.callTool<{
          customer: KhataCustomer;
          already_existed: boolean;
        }>(
          'billing_khata_mcp',
          'create_customer',
          {
            name,
            ...(phone ? { phone } : {}),
            ...(email ? { email } : {}),
            ...(address ? { address } : {}),
            ...(gstin ? { gstin } : {}),
            ...(creditLimit !== undefined ? { credit_limit: creditLimit } : {}),
            ...(openingBalance !== undefined ? { opening_balance: openingBalance } : {}),
          },
          { traceId, mode: modeUsed }
        );
        traces.push(custRes.trace);
        const created = custRes.data.customer;
        const existed = Boolean(custRes.data.already_existed);

        return c.json<VoiceCommandResponse>({
          traceId,
          mode: modeUsed,
          providerUsed,
          transcript,
          intent: 'create_customer',
          headline: existed
            ? `${created.name} is Already in Your Customer List`
            : `Added Customer: ${created.name}`,
          spokenReply: existed
            ? `${created.name} is already registered (balance ₹${created.khata_balance}). You can update their phone, address, or credit limit below.`
            : `Added ${created.name} to your customer list with a ₹${created.credit_limit.toLocaleString('en-IN')} credit limit. You can fill in their phone number and address right now.`,
          createdCustomer: created,
          confirmationCard: {
            title: existed ? `Existing Customer · ${created.name}` : `New Customer Added · ${created.name}`,
            subtitle: `${created.phone || 'Phone not set'} · ${created.address || 'Address not set'} · Limit ₹${created.credit_limit.toLocaleString('en-IN')}`,
            customerName: created.name,
            confidenceFlags: [],
            canUndo: false,
          },
          traces,
        });
      }
    }

    // --- Intent 4.4: Direct Grounded Conversational LLM Reply ---
    if (effectiveIntent === 'chat' && llmPlan?.directReply) {
      return c.json<VoiceCommandResponse>({
        traceId,
        mode: modeUsed,
        providerUsed,
        transcript,
        intent: 'chat',
        headline: 'Torus Assistant',
        spokenReply: llmPlan.directReply,
        traces,
      });
    }

    // --- Intent 4.5: Natural Language Store Queries (Customer History / Balances / Stock) ---
    if (effectiveIntent === 'query') {
      const qKind = llmPlan?.queryKind ?? deterministic.queryKind ?? 'sku_lookup';
      const qTarget = llmPlan?.queryTarget ?? deterministic.queryTarget;

      if (qKind === 'customer_history' && qTarget) {
        const [khataRes, txRes] = await Promise.all([
          mcp.callTool<{
            customers: KhataCustomer[];
            matched_customer: KhataCustomer | null;
            total_outstanding: number;
          }>('billing_khata_mcp', 'get_khata_ledger', { customer_query: qTarget }, { traceId, mode: modeUsed }),
          mcp.callTool<{ transactions: TransactionRecord[] }>(
            'billing_khata_mcp',
            'list_recent_transactions',
            { limit: 30 },
            { traceId, mode: modeUsed }
          ),
        ]);
        traces.push(khataRes.trace, txRes.trace);

        const matched = khataRes.data.matched_customer ?? khataRes.data.customers?.[0] ?? null;
        const custTxs = matched
          ? (txRes.data.transactions ?? []).filter(
              (t) => t.customer_id === matched.id && !t.undone
            )
          : [];

        const rawInvs = matched
          ? await db.all<Record<string, unknown>>(
              'SELECT * FROM invoices WHERE customer_id = ? ORDER BY id DESC',
              [matched.id]
            )
          : [];
        const rawSos = matched
          ? await db.all<Record<string, unknown>>(
              'SELECT * FROM sales_orders WHERE customer_id = ? ORDER BY id DESC',
              [matched.id]
            )
          : [];

        const custInvoices: InvoiceRecord[] = rawInvs.map((r) => ({
          id: Number(r.id),
          invoice_number: String(r.invoice_number),
          sales_order_id: r.sales_order_id !== null ? Number(r.sales_order_id) : null,
          customer_id: r.customer_id !== null ? Number(r.customer_id) : null,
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
        }));

        const custOrders: SalesOrderRecord[] = rawSos.map((r) => ({
          id: Number(r.id),
          order_number: String(r.order_number),
          customer_id: r.customer_id !== null ? Number(r.customer_id) : null,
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
        }));

        const summaryParts: string[] = [];
        for (const inv of custInvoices) {
          const itemStr = inv.items.map((i) => `${i.qty} ${i.unit} ${i.sku_name}`).join(', ');
          summaryParts.push(
            `Invoice ${inv.invoice_number} (${inv.status}, ₹${inv.total_amount}): ${itemStr}`
          );
        }
        for (const tx of custTxs) {
          summaryParts.push(`${tx.summary} (₹${tx.total_amount})`);
        }
        for (const so of custOrders.filter((o) => o.status !== 'invoiced')) {
          const itemStr = so.items.map((i) => `${i.qty} ${i.unit} ${i.sku_name}`).join(', ');
          summaryParts.push(`Order ${so.order_number} (${so.status}, ₹${so.total_amount}): ${itemStr}`);
        }

        const reply = matched
          ? `${matched.name} — Current Balance Due: ₹${matched.khata_balance.toLocaleString('en-IN')}. ${
              summaryParts.length > 0
                ? `Purchases & Records: ${summaryParts.join(' | ')}.`
                : 'No itemized bills recorded yet in this session.'
            }`
          : `Could not find a customer matching "${qTarget}".`;

        return c.json<VoiceCommandResponse>({
          traceId,
          mode: modeUsed,
          providerUsed,
          transcript,
          intent: 'query',
          headline: matched
            ? `${matched.name} · ₹${matched.khata_balance.toLocaleString('en-IN')} due`
            : 'Customer Lookup',
          spokenReply: reply,
          queryData: {
            kind: 'customer_history',
            customer: matched,
            customers: matched ? [matched] : [],
            transactions: custTxs,
            invoices: custInvoices,
            salesOrders: custOrders,
          },
          traces,
        });
      }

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

        const skuRecord = skus.find((s) => s.id === d.sku_id);
        const gstMeta = skuRecord
          ? { gst_rate: skuRecord.gst_rate, hsn_code: skuRecord.hsn_code }
          : resolveGstForProduct('Staples', d.sku_name);
        const gstSplit = extractInclusiveGst(d.line_total, gstMeta.gst_rate);

        lineItems.push({
          sku_id: d.sku_id,
          sku_name: d.sku_name,
          raw_qty: d.raw_qty,
          raw_unit: d.raw_unit,
          qty: d.actual_deducted,
          unit: d.base_unit,
          unit_price: d.unit_price,
          line_total: d.line_total,
          hsn_code: gstMeta.hsn_code,
          gst_rate: gstMeta.gst_rate,
          taxable_value: gstSplit.taxableValue,
          cgst_amount: gstSplit.cgstAmount,
          sgst_amount: gstSplit.sgstAmount,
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
      headline: 'Could Not Match Command',
      spokenReply:
        'I did not match a specific action. You can ask about any customer history (e.g. "What did Patel Bhai buy?"), check stock ("Check Amul milk stock"), log a sale, undo the last entry, or ask for the daily briefing.',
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
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `crm_add_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
      gstin?: string;
      credit_limit?: number;
      opening_balance?: number;
    };
    const name = String(body.name || '').trim();
    if (!name) {
      return c.json({ error: 'Customer name is required.' }, 400);
    }

    const res = await mcp.callTool<{ customer: KhataCustomer; already_existed: boolean }>(
      'billing_khata_mcp',
      'create_customer',
      {
        name,
        phone: String(body.phone || '').trim() || undefined,
        email: String(body.email || '').trim() || undefined,
        address: String(body.address || '').trim() || undefined,
        gstin: String(body.gstin || '').trim().toUpperCase() || undefined,
        credit_limit: body.credit_limit !== undefined ? Number(body.credit_limit) : 3000,
        opening_balance: body.opening_balance !== undefined ? Number(body.opening_balance) : 0,
      },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, customer: res.data.customer, trace: res.trace });
  });

  app.patch('/api/crm/customers/:id', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    if (!id) return c.json({ error: 'Invalid customer id' }, 400);
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `crm_upd_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
      gstin?: string;
      credit_limit?: number;
    };
    const res = await mcp.callTool<{ customer: KhataCustomer }>(
      'billing_khata_mcp',
      'update_customer',
      {
        customer_id: id,
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.gstin !== undefined ? { gstin: body.gstin } : {}),
        ...(body.credit_limit !== undefined ? { credit_limit: Number(body.credit_limit) } : {}),
      },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, customer: res.data.customer, summary: res.summary, trace: res.trace });
  });

  app.delete('/api/crm/customers/:id', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    if (!id) return c.json({ error: 'Invalid customer id' }, 400);
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `crm_del_${Date.now()}`;
    const res = await mcp.callTool<{ deleted: boolean; customer_id: number; name: string }>(
      'billing_khata_mcp',
      'delete_customer',
      { customer_id: id },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, ...res.data, summary: res.summary, trace: res.trace });
  });

  // --- Odoo-style ERP Endpoints: Inventory Product Create & Stock Adjustments ---
  app.post('/api/inventory/skus', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      sku_code?: string;
      category?: string;
      base_unit?: string;
      selling_price?: number;
      cost_price?: number;
      gst_rate?: number;
      hsn_code?: string;
      reorder_point?: number;
      opening_qty?: number;
      shelf_life_days?: number;
      supplier_id?: number;
    };
    const name = String(body.name || '').trim();
    if (!name) return c.json({ error: 'Product name is required.' }, 400);

    const skuCode =
      String(body.sku_code || '').trim().toUpperCase() ||
      `SKU-${Math.floor(10000 + Math.random() * 89999)}`;
    const category = String(body.category || 'Staples').trim();
    const baseUnit = String(body.base_unit || 'pack').trim();
    const sellingPrice = roundMoney(Math.max(1, Number(body.selling_price || 50)));
    const costPrice = roundMoney(Math.max(0.5, Number(body.cost_price || sellingPrice * 0.85)));
    const gstRule = resolveGstForProduct(category, name);
    const gstRate =
      body.gst_rate !== undefined && Number.isFinite(Number(body.gst_rate))
        ? Math.max(0, Number(body.gst_rate))
        : gstRule.gst_rate;
    const hsnCode = String(body.hsn_code || '').trim() || gstRule.hsn_code;
    const reorderPoint = Math.max(1, Number(body.reorder_point || 5));
    const shelfLife = Math.max(1, Number(body.shelf_life_days || 180));
    const supplierId = Number(body.supplier_id || 1);
    const aliases = Array.from(
      new Set([name.toLowerCase(), ...name.toLowerCase().split(/\s+/).filter((w) => w.length >= 3)])
    );

    const res = await db.run(
      `INSERT INTO skus (sku_code, name, hinglish_aliases, category, base_unit, selling_price, cost_price, gst_rate, hsn_code, reorder_point, reorder_qty, default_shelf_life_days, supplier_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        skuCode,
        name,
        JSON.stringify(aliases),
        category,
        baseUnit,
        sellingPrice,
        costPrice,
        gstRate,
        hsnCode,
        reorderPoint,
        reorderPoint * 2,
        shelfLife,
        supplierId,
      ]
    );

    const openingQty = Number(body.opening_qty || 0);
    if (openingQty > 0) {
      const batchCode = `${skuCode.slice(0, 6)}-OPEN`;
      await db.run(
        `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'manual', 'Opening stock')`,
        [res.lastInsertRowid, batchCode, openingQty, openingQty, costPrice, addDaysIso(shelfLife)]
      );
      await db.run(
        `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
         VALUES (?, 'receipt', ?, ?, ?, 'Opening Balance', 'Main Store', 'New product opening stock')`,
        [`WH/IN/${res.lastInsertRowid}`, res.lastInsertRowid, name, openingQty]
      );
    }

    return c.json({
      ok: true,
      sku_id: res.lastInsertRowid,
      sku_code: skuCode,
      name,
      gst_rate: gstRate,
      hsn_code: hsnCode,
    });
  });

  app.post('/api/inventory/adjust', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as {
      sku_id?: number;
      qty_delta?: number;
      move_type?: 'adjustment' | 'scrap' | 'receipt';
      reason?: string;
      expiry_date?: string;
    };
    const skuId = Number(body.sku_id || 0);
    const delta = roundQty(Number(body.qty_delta || 0));
    if (!skuId || delta === 0) return c.json({ error: 'Valid sku_id and non-zero qty_delta required.' }, 400);

    const sku = await db.get<{ id: number; name: string; cost_price: number; default_shelf_life_days: number }>(
      'SELECT id, name, cost_price, default_shelf_life_days FROM skus WHERE id = ?',
      [skuId]
    );
    if (!sku) return c.json({ error: 'Product not found.' }, 404);

    if (delta > 0) {
      const exp = body.expiry_date || addDaysIso(Number(sku.default_shelf_life_days || 180));
      const code = `ADJ-${Math.floor(1000 + Math.random() * 9000)}`;
      await db.run(
        `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'adjustment', ?)`,
        [sku.id, code, delta, delta, sku.cost_price, exp, body.reason || 'Manual stock adjustment']
      );
    } else {
      let toRemove = Math.abs(delta);
      const batches = await db.all<{ id: number; qty_remaining: number }>(
        'SELECT id, qty_remaining FROM inventory_batches WHERE sku_id = ? AND qty_remaining > 0 ORDER BY expiry_date ASC, id ASC',
        [sku.id]
      );
      for (const b of batches) {
        if (toRemove <= 0) break;
        const avail = Number(b.qty_remaining);
        const take = Math.min(avail, toRemove);
        await db.run('UPDATE inventory_batches SET qty_remaining = ? WHERE id = ?', [
          roundQty(avail - take),
          b.id,
        ]);
        toRemove = roundQty(toRemove - take);
      }
    }

    const moveType = body.move_type || (delta < 0 ? 'adjustment' : 'receipt');
    const ref = `WH/${moveType === 'scrap' ? 'SCRAP' : 'ADJ'}/${Math.floor(100 + Math.random() * 900)}`;
    await db.run(
      `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ref,
        moveType,
        sku.id,
        sku.name,
        delta,
        delta > 0 ? 'Inventory Adjustment' : 'Main Store',
        delta > 0 ? 'Main Store' : moveType === 'scrap' ? 'Scrap / Expired' : 'Inventory Loss',
        body.reason || 'Manual inventory adjustment',
      ]
    );

    return c.json({ ok: true, reference: ref, summary: `Adjusted ${sku.name} by ${delta > 0 ? '+' : ''}${delta}` });
  });

  // --- Odoo-style CRM Deals Pipeline ---
  app.post('/api/crm/deals', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as Partial<CrmDeal>;
    const title = String(body.title || '').trim();
    const customerName = String(body.customer_name || 'Walk-in Lead').trim();
    if (!title) return c.json({ error: 'Deal title is required.' }, 400);

    const stage = body.stage || 'new';
    const probMap: Record<string, number> = { new: 25, qualified: 50, proposal: 75, won: 100 };
    const res = await db.run(
      `INSERT INTO crm_deals (title, customer_id, customer_name, stage, expected_revenue, probability, priority, expected_close_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        body.customer_id ?? null,
        customerName,
        stage,
        roundMoney(Number(body.expected_revenue || 0)),
        Number(body.probability ?? probMap[stage] ?? 25),
        body.priority || 'medium',
        body.expected_close_date || addDaysIso(7),
        body.notes || null,
      ]
    );
    return c.json({ ok: true, id: res.lastInsertRowid });
  });

  app.patch('/api/crm/deals/:id', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { stage?: CrmDeal['stage'] };
    const stage = body.stage;
    if (!stage || !['new', 'qualified', 'proposal', 'won'].includes(stage)) {
      return c.json({ error: 'Invalid stage' }, 400);
    }
    const probMap: Record<string, number> = { new: 25, qualified: 50, proposal: 75, won: 100 };
    await db.run('UPDATE crm_deals SET stage = ?, probability = ? WHERE id = ?', [
      stage,
      probMap[stage],
      id,
    ]);
    return c.json({ ok: true, id, stage });
  });

  // --- Odoo-style Sales Orders & Quotations ---
  app.post('/api/sales/orders', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as {
      customer_id?: number | null;
      customer_name?: string;
      items?: Array<{ sku_id: number; qty: number }>;
      notes?: string;
    };
    const rawItems = body.items ?? [];
    if (rawItems.length === 0) return c.json({ error: 'Add at least one line item.' }, 400);

    const lines: SalesOrderLine[] = [];
    for (const ri of rawItems) {
      const sku = await db.get<{
        id: number;
        name: string;
        category: string;
        base_unit: string;
        selling_price: number;
        gst_rate?: number | null;
        hsn_code?: string | null;
      }>(
        'SELECT id, name, category, base_unit, selling_price, gst_rate, hsn_code FROM skus WHERE id = ?',
        [ri.sku_id]
      );
      if (!sku) continue;
      const qty = Math.max(1, Number(ri.qty || 1));
      const grossTotal = roundMoney(qty * Number(sku.selling_price));
      const gstRule = resolveGstForProduct(sku.category, sku.name);
      const hasCustomHsn = Boolean(sku.hsn_code && String(sku.hsn_code).trim().length > 0);
      const gstRate =
        hasCustomHsn && sku.gst_rate !== undefined && sku.gst_rate !== null
          ? Number(sku.gst_rate)
          : gstRule.gst_rate;
      const hsnCode = hasCustomHsn ? String(sku.hsn_code) : gstRule.hsn_code;
      const gstSplit = extractInclusiveGst(grossTotal, gstRate);

      lines.push({
        sku_id: sku.id,
        sku_name: sku.name,
        qty,
        unit: sku.base_unit,
        unit_price: Number(sku.selling_price),
        line_total: grossTotal,
        hsn_code: hsnCode,
        gst_rate: gstRate,
        taxable_value: gstSplit.taxableValue,
        cgst_amount: gstSplit.cgstAmount,
        sgst_amount: gstSplit.sgstAmount,
      });
    }

    // MRP is GST-inclusive: subtotal = taxable base value, taxAmount = CGST + SGST, totalAmount = exact MRP sum
    const subtotal = roundMoney(lines.reduce((s, l) => s + (l.taxable_value ?? l.line_total), 0));
    const totalAmount = roundMoney(lines.reduce((s, l) => s + l.line_total, 0));
    const taxAmount = roundMoney(totalAmount - subtotal);
    const orderNo = `SO-2026-${Math.floor(100 + Math.random() * 899)}`;

    const res = await db.run(
      `INSERT INTO sales_orders (order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes)
       VALUES (?, ?, ?, 'quotation', ?, ?, ?, ?, ?)`,
      [
        orderNo,
        body.customer_id ?? null,
        String(body.customer_name || 'Walk-in Customer'),
        JSON.stringify(lines),
        subtotal,
        taxAmount,
        totalAmount,
        body.notes || null,
      ]
    );
    return c.json({ ok: true, id: res.lastInsertRowid, order_number: orderNo, total_amount: totalAmount });
  });

  app.post('/api/sales/orders/:id/confirm', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    const order = await db.get<Record<string, unknown>>('SELECT * FROM sales_orders WHERE id = ?', [id]);
    if (!order) return c.json({ error: 'Sales order not found' }, 404);
    if (order.status !== 'quotation') return c.json({ ok: true, message: 'Already confirmed' });

    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `so_confirm_${id}_${Date.now()}`;

    const items = JSON.parse(String(order.items_json || '[]')) as SalesOrderLine[];
    for (const item of items) {
      await mcp.callTool(
        'inventory_mcp',
        'deduct_stock_fefo',
        { sku_id: item.sku_id, quantity: item.qty, unit: item.unit, prefer_newest_batch: false },
        { traceId, mode: aiStatus.mode }
      );
      await db.run(
        `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
         VALUES (?, 'delivery', ?, ?, ?, 'Main Store', ?, ?)`,
        [String(order.order_number), item.sku_id, item.sku_name, -item.qty, String(order.customer_name), 'Sales Order confirmed']
      );
    }

    await db.run("UPDATE sales_orders SET status = 'confirmed' WHERE id = ?", [id]);
    return c.json({ ok: true, summary: `Confirmed ${order.order_number} and deducted FEFO inventory via inventory_mcp` });
  });

  app.post('/api/sales/orders/:id/invoice', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    const order = await db.get<Record<string, unknown>>('SELECT * FROM sales_orders WHERE id = ?', [id]);
    if (!order) return c.json({ error: 'Sales order not found' }, 404);

    const invNo = `INV-2026-${Math.floor(100 + Math.random() * 899)}`;
    const subtotal = roundMoney(Number(order.subtotal));
    const halfTax = roundMoney(Number(order.tax_amount) / 2);
    const total = roundMoney(Number(order.total_amount));

    const res = await db.run(
      `INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date)
       VALUES (?, ?, ?, ?, 'posted', ?, ?, ?, ?, ?, 0, ?)`,
      [
        invNo,
        id,
        order.customer_id !== null && order.customer_id !== undefined ? Number(order.customer_id) : null,
        String(order.customer_name),
        String(order.items_json),
        subtotal,
        halfTax,
        halfTax,
        total,
        addDaysIso(7),
      ]
    );

    await db.run("UPDATE sales_orders SET status = 'invoiced' WHERE id = ?", [id]);
    return c.json({ ok: true, id: res.lastInsertRowid, invoice_number: invNo, summary: `Created GST Invoice ${invNo}` });
  });

  // --- Odoo-style Invoicing (Direct MRP-Inclusive GST Invoice Creation) ---
  app.post('/api/invoices', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as {
      customer_id?: number | null;
      customer_name?: string;
      items?: Array<{ sku_id: number; qty: number }>;
      due_days?: number;
      deduct_stock?: boolean;
    };
    const rawItems = body.items ?? [];
    if (rawItems.length === 0) return c.json({ error: 'Add at least one product to invoice.' }, 400);

    const lines: SalesOrderLine[] = [];
    for (const ri of rawItems) {
      const sku = await db.get<{
        id: number;
        name: string;
        category: string;
        base_unit: string;
        selling_price: number;
        gst_rate?: number | null;
        hsn_code?: string | null;
      }>(
        'SELECT id, name, category, base_unit, selling_price, gst_rate, hsn_code FROM skus WHERE id = ?',
        [ri.sku_id]
      );
      if (!sku) continue;
      const qty = Math.max(1, Number(ri.qty || 1));
      const grossTotal = roundMoney(qty * Number(sku.selling_price));
      const gstRule = resolveGstForProduct(sku.category, sku.name);
      const hasCustomHsn = Boolean(sku.hsn_code && String(sku.hsn_code).trim().length > 0);
      const gstRate =
        hasCustomHsn && sku.gst_rate !== undefined && sku.gst_rate !== null
          ? Number(sku.gst_rate)
          : gstRule.gst_rate;
      const hsnCode = hasCustomHsn ? String(sku.hsn_code) : gstRule.hsn_code;
      const gstSplit = extractInclusiveGst(grossTotal, gstRate);

      lines.push({
        sku_id: sku.id,
        sku_name: sku.name,
        qty,
        unit: sku.base_unit,
        unit_price: Number(sku.selling_price),
        line_total: grossTotal,
        hsn_code: hsnCode,
        gst_rate: gstRate,
        taxable_value: gstSplit.taxableValue,
        cgst_amount: gstSplit.cgstAmount,
        sgst_amount: gstSplit.sgstAmount,
      });
    }

    if (lines.length === 0) return c.json({ error: 'No valid products found.' }, 400);

    const subtotal = roundMoney(lines.reduce((s, l) => s + (l.taxable_value ?? l.line_total), 0));
    const cgst = roundMoney(lines.reduce((s, l) => s + (l.cgst_amount ?? 0), 0));
    const sgst = roundMoney(lines.reduce((s, l) => s + (l.sgst_amount ?? 0), 0));
    const total = roundMoney(lines.reduce((s, l) => s + l.line_total, 0));
    const invNo = `INV-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    const dueDate = addDaysIso(Math.max(0, Number(body.due_days ?? 7)));

    const res = await db.run(
      `INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date)
       VALUES (?, NULL, ?, ?, 'posted', ?, ?, ?, ?, ?, 0, ?)`,
      [
        invNo,
        body.customer_id ?? null,
        String(body.customer_name || 'Walk-in Customer'),
        JSON.stringify(lines),
        subtotal,
        cgst,
        sgst,
        total,
        dueDate,
      ]
    );

    return c.json({
      ok: true,
      id: res.lastInsertRowid,
      invoice_number: invNo,
      subtotal,
      cgst_amount: cgst,
      sgst_amount: sgst,
      total_amount: total,
      items: lines,
      summary: `Generated GST Tax Invoice ${invNo} (MRP ₹${total}, incl. ₹${roundMoney(cgst + sgst)} GST)`,
    });
  });

  app.post('/api/invoices/:id/pay', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    const inv = await db.get<Record<string, unknown>>('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!inv) return c.json({ error: 'Invoice not found' }, 404);
    if (inv.status === 'paid') return c.json({ ok: true, summary: 'Already paid' });

    const total = roundMoney(Number(inv.total_amount));
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    await db.run("UPDATE invoices SET status = 'paid', amount_paid = ?, paid_at = ? WHERE id = ?", [
      total,
      nowIso,
      id,
    ]);

    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    await mcp.callTool(
      'billing_khata_mcp',
      'create_bill_entry',
      {
        tx_type: 'sale_upi',
        customer_id: inv.customer_id !== null ? Number(inv.customer_id) : null,
        customer_name: String(inv.customer_name),
        summary: `Invoice ${inv.invoice_number} paid by ${inv.customer_name}`,
        items: JSON.parse(String(inv.items_json || '[]')),
      },
      { traceId: `inv_pay_${id}_${Date.now()}`, mode: aiStatus.mode }
    );

    return c.json({ ok: true, summary: `Marked ${inv.invoice_number} as Paid (₹${total})` });
  });

  // --- Live Architecture & MCP Topology Probe ---
  app.get('/api/system/topology', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);

    const [invProbe, billProbe, restockProbe] = await Promise.all([
      mcp.probeServer('inventory_mcp'),
      mcp.probeServer('billing_khata_mcp'),
      mcp.probeServer('restock_mcp'),
    ]);

    const tableNames = [
      'skus',
      'inventory_batches',
      'khata_customers',
      'crm_deals',
      'sales_orders',
      'invoices',
      'transactions',
      'suppliers',
      'stock_moves',
    ];
    const tables: Record<string, number> = {};
    for (const tbl of tableNames) {
      const row = await db.get<{ cnt: number }>(`SELECT COUNT(*) as cnt FROM ${tbl}`);
      tables[tbl] = Number(row?.cnt ?? 0);
    }

    const snapshot: SystemTopologySnapshot = {
      checkedAt: new Date().toISOString(),
      runtime: db.dialect === 'd1' ? 'Cloudflare Workers + D1' : 'Node 24 + SQLite WAL',
      database: {
        dialect: db.dialect,
        tables,
      },
      orchestrator: {
        status: 'online',
        aiMode: aiStatus.mode,
        llmProvider: aiStatus.llmProvider,
        totalTracesRecorded: getTraceHistory(120).length,
      },
      mcpServers: [
        {
          ...invProbe,
          label: 'Inventory MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Inventory', 'Sales Orders', 'Bill Scanner'],
        },
        {
          ...billProbe,
          label: 'Billing & CRM MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Customers', 'Transactions', 'Invoicing'],
        },
        {
          ...restockProbe,
          label: 'Restock & Suppliers MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Suppliers'],
        },
      ],
    };

    return c.json(snapshot);
  });

  app.post('/api/system/ping-mcp', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as { server?: McpServerName };
    const server = body.server || 'inventory_mcp';
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `ping_${Date.now()}`;

    const toolMap: Record<McpServerName, string> = {
      inventory_mcp: 'list_inventory',
      billing_khata_mcp: 'get_khata_ledger',
      restock_mcp: 'list_suppliers',
    };
    const outcome = await mcp.callTool(server, toolMap[server], {}, { traceId, mode: aiStatus.mode });
    return c.json({ ok: true, server, tool: toolMap[server], latencyMs: outcome.trace.latencyMs, summary: outcome.summary });
  });

  app.get('/api/addons/cctv', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    return c.json(await loadCctvSnapshot(db));
  });

  app.post('/api/addons/cctv/scan', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const result = await runCctvScan(db);
    const snapshot = await loadCctvSnapshot(db);
    return c.json({ ok: true, ...result, snapshot });
  });

  app.post('/api/addons/cctv/alerts/:id', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const id = Number(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { status?: string };
    const status = body.status === 'cleared' ? 'cleared' : 'dismissed';
    const alert = await setCctvAlertStatus(db, id, status);
    if (!alert) return c.json({ ok: false, error: 'Alert not found' }, 404);
    return c.json({ ok: true, alert, snapshot: await loadCctvSnapshot(db) });
  });

  app.get('/api/addons/staff', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    return c.json(await loadStaff(db));
  });

  app.post('/api/addons/staff', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; role?: string };
    try {
      return c.json({ ok: true, ...(await addEmployee(db, body.name || '', body.role || 'Staff')) });
    } catch (err) {
      return c.json({ ok: false, error: err instanceof Error ? err.message : 'Could not add employee' }, 400);
    }
  });

  app.post('/api/addons/staff/:id/punch', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as { action?: string };
    const action = body.action === 'out' ? 'out' : 'in';
    const board = await punchEmployee(db, Number(c.req.param('id')), action);
    if (!board) return c.json({ ok: false, error: 'Employee not found' }, 404);
    return c.json({ ok: true, ...board });
  });

  app.get('/api/addons/fridges', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    return c.json({ fridges: await loadFridges(db) });
  });

  app.post('/api/addons/fridges/read', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    return c.json({ ok: true, fridges: await readFridgeSensors(db) });
  });

  // --- QR & Barcode Scanner POS Auto-Billing Addon ---
  app.post('/api/addons/scanner/checkout', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const settings = resolveAiSettings(options.envSettings, c.req.raw.headers);
    const aiStatus = computeAiStatus(settings);
    const mcp = new McpOrchestratorClient(db, options.mcpConfig);
    const traceId = `scan_bill_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      items?: Array<{ sku_id?: number; code?: string; qty?: number }>;
      payment_mode?: 'sale_cash' | 'sale_upi' | 'sale_khata';
      customer_id?: number | null;
      customer_name?: string | null;
      generate_gst_invoice?: boolean;
    };

    const rawItems = body.items ?? [];
    if (rawItems.length === 0) {
      return c.json({ error: 'Scan at least one product before billing.' }, 400);
    }

    const invCatalog = await mcp.callTool<{ skus: SkuRecord[] }>(
      'inventory_mcp',
      'list_inventory',
      {},
      { traceId, mode: aiStatus.mode }
    );
    const allSkus = invCatalog.data.skus ?? [];

    const lineItems: TransactionLineItem[] = [];
    const invoiceLines: SalesOrderLine[] = [];
    const traces: McpTraceEvent[] = [invCatalog.trace];

    for (const ri of rawItems) {
      let sku: SkuRecord | undefined;
      if (ri.sku_id) {
        sku = allSkus.find((s) => s.id === Number(ri.sku_id));
      } else if (ri.code) {
        const cleanCode = String(ri.code).trim().toLowerCase();
        // Match sku_code, synthetic EAN-13 (89010000000XX), or name/alias
        sku = allSkus.find((s) => {
          const ean = `89010000${String(s.id).padStart(5, '0')}`;
          return (
            s.sku_code.toLowerCase() === cleanCode ||
            ean === cleanCode ||
            s.name.toLowerCase().includes(cleanCode) ||
            s.hinglish_aliases.some((a) => a.toLowerCase() === cleanCode)
          );
        });
      }
      if (!sku) continue;

      const qty = Math.max(1, Number(ri.qty || 1));
      const dedRes = await mcp.callTool<{
        sku_id: number;
        sku_name: string;
        raw_qty: number;
        raw_unit: string;
        actual_deducted: number;
        base_unit: string;
        unit_price: number;
        line_total: number;
        batch_deductions: BatchDeduction[];
      }>(
        'inventory_mcp',
        'deduct_stock_fefo',
        { sku_id: sku.id, quantity: qty, unit: sku.base_unit, prefer_newest_batch: false },
        { traceId, mode: aiStatus.mode }
      );
      traces.push(dedRes.trace);

      const d = dedRes.data;
      const gstSplit = extractInclusiveGst(d.line_total, sku.gst_rate);
      lineItems.push({
        sku_id: d.sku_id,
        sku_name: d.sku_name,
        raw_qty: d.raw_qty,
        raw_unit: d.raw_unit,
        qty: d.actual_deducted,
        unit: d.base_unit,
        unit_price: d.unit_price,
        line_total: d.line_total,
        hsn_code: sku.hsn_code,
        gst_rate: sku.gst_rate,
        taxable_value: gstSplit.taxableValue,
        cgst_amount: gstSplit.cgstAmount,
        sgst_amount: gstSplit.sgstAmount,
        batch_deductions: d.batch_deductions,
      });

      invoiceLines.push({
        sku_id: d.sku_id,
        sku_name: d.sku_name,
        qty: d.actual_deducted,
        unit: d.base_unit,
        unit_price: d.unit_price,
        line_total: d.line_total,
        hsn_code: sku.hsn_code,
        gst_rate: sku.gst_rate,
        taxable_value: gstSplit.taxableValue,
        cgst_amount: gstSplit.cgstAmount,
        sgst_amount: gstSplit.sgstAmount,
      });
    }

    if (lineItems.length === 0) {
      return c.json({ error: 'No matching inventory products found for scanned codes.' }, 404);
    }

    const paymentMode = body.payment_mode || 'sale_cash';
    const customerName = body.customer_name?.trim() || null;
    const summary = `Barcode POS: ${lineItems
      .map((l) => `${l.qty} ${l.unit} ${l.sku_name.split(' ').slice(0, 3).join(' ')}`)
      .join(' + ')} (${paymentMode === 'sale_khata' ? `Khata - ${customerName || 'Customer'}` : paymentMode === 'sale_upi' ? 'UPI' : 'Cash'})`;

    const billRes = await mcp.callTool<{
      transaction: TransactionRecord;
      customer_updated: KhataCustomer | null;
    }>(
      'billing_khata_mcp',
      'create_bill_entry',
      {
        tx_type: paymentMode,
        customer_id: body.customer_id ?? null,
        customer_name: customerName,
        transcript: `QR/Barcode Auto-Bill (${lineItems.length} item${lineItems.length > 1 ? 's' : ''})`,
        summary,
        items: lineItems as unknown as Array<Record<string, unknown>>,
        confidence_flags: [],
      },
      { traceId, mode: aiStatus.mode }
    );
    traces.push(billRes.trace);

    const subtotal = roundMoney(invoiceLines.reduce((s, l) => s + (l.taxable_value ?? l.line_total), 0));
    const cgst = roundMoney(invoiceLines.reduce((s, l) => s + (l.cgst_amount ?? 0), 0));
    const sgst = roundMoney(invoiceLines.reduce((s, l) => s + (l.sgst_amount ?? 0), 0));
    const total = roundMoney(invoiceLines.reduce((s, l) => s + l.line_total, 0));

    let invoice: InvoiceRecord | null = null;
    if (body.generate_gst_invoice !== false) {
      const invNo = `POS-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const isPaidNow = paymentMode !== 'sale_khata';
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const dueDate = addDaysIso(isPaidNow ? 0 : 7);
      const invRes = await db.run(
        `INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date, paid_at)
         VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invNo,
          body.customer_id ?? null,
          customerName || 'Walk-in Customer',
          isPaidNow ? 'paid' : 'posted',
          JSON.stringify(invoiceLines),
          subtotal,
          cgst,
          sgst,
          total,
          isPaidNow ? total : 0,
          dueDate,
          isPaidNow ? nowIso : null,
        ]
      );
      invoice = {
        id: invRes.lastInsertRowid,
        invoice_number: invNo,
        sales_order_id: null,
        customer_id: body.customer_id ?? null,
        customer_name: customerName || 'Walk-in Customer',
        status: isPaidNow ? 'paid' : 'posted',
        items: invoiceLines,
        subtotal,
        cgst_amount: cgst,
        sgst_amount: sgst,
        total_amount: total,
        amount_paid: isPaidNow ? total : 0,
        due_date: dueDate,
        paid_at: isPaidNow ? nowIso : null,
        created_at: nowIso,
      };
    }

    return c.json({
      ok: true,
      transaction: billRes.data.transaction,
      invoice,
      subtotal,
      cgst_amount: cgst,
      sgst_amount: sgst,
      total_amount: total,
      summary: `Billed ₹${total} (${lineItems.length} scanned item${lineItems.length > 1 ? 's' : ''}, incl. ₹${roundMoney(cgst + sgst)} GST)`,
      traces,
    });
  });

  app.post('/api/addons/fridges/:id/door', async (c) => {
    const db = options.getDb();
    await db.ensureSeeded();
    const body = (await c.req.json().catch(() => ({}))) as { open?: boolean };
    const fridges = await setFridgeDoor(db, Number(c.req.param('id')), Boolean(body.open));
    if (!fridges) return c.json({ ok: false, error: 'Fridge not found' }, 404);
    return c.json({ ok: true, fridges });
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
