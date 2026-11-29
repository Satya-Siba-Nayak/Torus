import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { archiveInactiveZeroDebtCustomers } from '@torus/db';
import {
  defaultSkuBarcode,
  parsePhoneParts,
  resolveGstForProduct,
  roundMoney,
  type CrmDeal,
  type KhataCustomer,
  type McpServerName,
  type McpToolDetail,
  type RuntimeAiSettings,
  type ShopProfile,
  type SkuRecord,
  type StockMoveRecord,
  type Supplier,
  type SystemTopologySnapshot,
  type TransactionRecord,
} from '@torus/shared';
import { BUNDLED_SAMPLE_BILLS } from '../ai/bill-ocr.js';
import { sanitizeAttemptReason } from '../ai/key-pool.js';
import { clearTraceHistory, getTraceHistory, subscribeTrace } from '../trace-bus.js';
import {
  computeAiStatus,
  loadShopProfile,
  mapInvoiceRow,
  mapSalesOrderRow,
  type AppBindings,
  type AppContext,
  type AppRouteContext,
} from './context.js';

const VALID_MCP_SERVERS = new Set<McpServerName>([
  'inventory_mcp',
  'billing_khata_mcp',
  'restock_mcp',
]);

const MCP_TOOL_SAMPLE_ARGS: Record<string, Record<string, unknown>> = {
  list_inventory: { filter: 'all' },
  lookup_sku: { query: 'amul doodh', limit: 3 },
  deduct_stock_fefo: {
    sku_query: 'Amul Taaza Toned Milk 500ml',
    quantity: 1,
    unit: 'pouch',
    prefer_newest_batch: false,
  },
  add_stock_batch: {
    sku_query: 'Parle-G Gold Biscuits 100g',
    qty: 10,
    unit_cost: 8.5,
  },
  create_sku: {
    name: 'Organic Green Tea 100g',
    category: 'Beverages',
    base_unit: 'pack',
    selling_price: 120,
    opening_qty: 5,
  },
  ingest_supplier_bill_batches: {
    supplier_id: 1,
    invoice_no: 'DEMO-101',
    items: [{ sku_id: 1, qty: 6, unit_cost: 25 }],
  },
  get_morning_briefing_data: {},
  list_fridges: {},
  register_cold_unit: { name: 'Shop freezer', kind: 'freezer', location: 'Back store' },
  set_fridge_door: { fridge_id: 1, open: false },
  assign_product_fridge: { sku_id: 1, fridge_id: 1 },
  list_employee_log: {},
  punch_employee: { employee_name: 'Ramesh', action: 'out' },
  get_cctv_snapshot: {},
  dismiss_cctv_alert: { alert_id: 1 },
  get_khata_ledger: {},
  create_bill_entry: {
    tx_type: 'sale_cash',
    summary: 'Counter sale test',
    items: [
      {
        sku_id: 1,
        sku_name: 'Amul Taaza Toned Milk 500ml',
        qty: 1,
        unit: 'pouch',
        unit_price: 28,
        line_total: 28,
      },
    ],
  },
  record_khata_payment: {
    customer_query: 'Sharma ji',
    amount: 50,
    payment_method: 'UPI',
  },
  undo_last_transaction: {},
  list_recent_transactions: { limit: 10 },
  create_customer: {
    name: 'Demo Customer',
    phone: '+919820011223',
    credit_limit: 3000,
  },
  update_customer: {
    customer_id: 1,
    credit_limit: 5000,
  },
  delete_customer: {
    customer_id: 999,
  },
  list_suppliers: {},
  create_supplier: {
    name: 'Metro Wholesale Depot',
    contact_name: 'Rohan',
    whatsapp_phone: '+919820099887',
    category: 'Beverages',
    lead_time_days: 1,
  },
  analyze_restock_needs: { include_near_threshold: true },
  generate_whatsapp_restock_orders: { shop_name: 'Torus Retail Mart' },
};

export function createSystemRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  function verifyAdminPin(
    c: AppContext,
    body: { pin?: string; confirm?: string },
    requireConfirmWhenNoPin: boolean
  ): string | null {
    const envPin = ctx.getAdminResetPin(c);
    const providedPin = typeof body.pin === 'string' ? body.pin.trim() : '';
    if (envPin) {
      if (providedPin === envPin) return null;
      return 'Invalid Admin PIN. Enter the ADMIN_RESET_PIN configured in server secrets.';
    }
    if (!requireConfirmWhenNoPin) return null;
    const confirm = typeof body.confirm === 'string' ? body.confirm.trim().toUpperCase() : '';
    if (confirm === 'CONFIRM' || providedPin.length > 0) return null;
    return 'Confirmation required. Send confirm: "CONFIRM" (or configure ADMIN_RESET_PIN on server).';
  }

  router.get('/api/health', async (c) => {
    const db = await ctx.getDb(c);
    const storeState = await db.getStoreState();
    const ai = ctx.getAiStatus(c);
    return c.json({
      status: 'ok',
      runtime: db.dialect === 'd1' ? 'cloudflare_workers_d1' : 'docker_node_sqlite_wal',
      storeState,
      adminPinConfigured: Boolean(ctx.getAdminResetPin(c)),
      ai,
      ocr: {
        defaultProvider: 'sarvam_ocr',
        fallbackProvider: 'gemini_vision',
        activeProvider: ai.hasSarvamKey
          ? 'sarvam_ocr'
          : ai.hasGeminiKey
            ? 'gemini_vision'
            : 'demo_parser',
        sarvamConfigured: ai.hasSarvamKey,
        geminiConfigured: ai.hasGeminiKey,
      },
      mcpEndpoints: {
        inventory: '/mcp/inventory',
        billing: '/mcp/billing',
        restock: '/mcp/restock',
      },
    });
  });

  router.get('/api/settings', (c) => {
    const settings = ctx.getSettings(c);
    return c.json({
      ai: computeAiStatus(settings),
      geminiModel: settings.geminiModel,
      groqModel: settings.groqModel,
      openrouterModel: settings.openrouterModel,
      preferredProvider: settings.preferredProvider,
    });
  });

  router.post('/api/settings', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as RuntimeAiSettings;
    ctx.updateRuntimeOverrides(body);
    return c.json({ ok: true, ai: ctx.getAiStatus(c) });
  });

  router.get('/api/shop-profile', async (c) => {
    const db = await ctx.getDb(c);
    const profile = await loadShopProfile(db);
    return c.json({ ok: true, shopProfile: profile });
  });

  router.post('/api/shop-profile', async (c) => {
    const db = await ctx.getDb(c);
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

  router.get('/api/trace/history', (c) => {
    return c.json({ traces: getTraceHistory(60) });
  });

  router.get('/api/trace/stream', (c) => {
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

  router.get('/api/dashboard', async (c) => {
    const db = await ctx.getDb(c);
    await db.ensureSeeded();
    await archiveInactiveZeroDebtCustomers(db);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const silent = c.req.query('trace') === '1';
    const storeState = await db.getStoreState();
    const adminPinConfigured = Boolean(ctx.getAdminResetPin(c));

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
          { limit: 100 },
          { traceId, mode: aiStatus.mode }
        ),
        mcp.callTool<{ suppliers: Supplier[] }>('restock_mcp', 'list_suppliers', {}, { traceId, mode: aiStatus.mode }),
      ]);
      return c.json({
        ai: aiStatus,
        storeState,
        adminPinConfigured,
        skus: inv.data.skus,
        customers: khata.data.customers,
        totalKhataOutstanding: khata.data.total_outstanding,
        transactions: tx.data.transactions,
        suppliers: sup.data.suppliers,
        sampleBills: BUNDLED_SAMPLE_BILLS,
        traces: getTraceHistory(40),
      });
    }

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
      LIMIT 100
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
        barcode: String(s.barcode || '').trim() || defaultSkuBarcode(id),
        fridge_id: s.fridge_id != null && Number(s.fridge_id) > 0 ? Number(s.fridge_id) : null,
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

    const customers: KhataCustomer[] = rawCustomers.map((r) => {
      const phoneParts = parsePhoneParts(
        r.phone ? String(r.phone) : '',
        r.phone_country_code ? String(r.phone_country_code) : null,
        r.phone_number ? String(r.phone_number) : null
      );
      return {
        id: Number(r.id),
        name: String(r.name),
        aliases: (() => {
          try {
            return JSON.parse(String(r.aliases));
          } catch {
            return [];
          }
        })(),
        phone: phoneParts.formatted || String(r.phone || ''),
        phone_country_code: phoneParts.countryCode,
        phone_number: phoneParts.localNumber,
        email: String(r.email || ''),
        address: String(r.address || ''),
        gstin: String(r.gstin || ''),
        khata_balance: roundMoney(Number(r.khata_balance)),
        credit_limit: roundMoney(Number(r.credit_limit)),
        last_transaction_at: r.last_transaction_at ? String(r.last_transaction_at) : null,
        archived: Boolean(r.archived),
        archived_at: r.archived_at ? String(r.archived_at) : null,
        archive_exempt: Boolean(r.archive_exempt),
      };
    });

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
          const parsed = JSON.parse(String(r.confidence_flags_json));
          return Array.isArray(parsed) ? parsed : [];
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

    const salesOrders = rawSalesOrders.map(mapSalesOrderRow);
    const invoices = rawInvoices.map(mapInvoiceRow);
    const shopProfile = await loadShopProfile(db);

    return c.json({
      ai: aiStatus,
      storeState,
      adminPinConfigured,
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

  router.get('/api/system/topology', async (c) => {
    const db = await ctx.getDb(c);
    await db.ensureSeeded();
    await archiveInactiveZeroDebtCustomers(db);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);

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

    const buildToolDetails = (
      toolMeta: Array<{ name: string; description: string }>
    ): McpToolDetail[] =>
      toolMeta.map((t) => ({
        name: t.name,
        description: t.description,
        sampleArgs: MCP_TOOL_SAMPLE_ARGS[t.name] ?? {},
      }));

    const { toolMeta: invMeta, ...invRest } = invProbe;
    const { toolMeta: billMeta, ...billRest } = billProbe;
    const { toolMeta: restockMeta, ...restockRest } = restockProbe;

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
          ...invRest,
          toolDetails: buildToolDetails(invMeta),
          label: 'Inventory MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Inventory', 'Fridge Watch', 'Sales Orders', 'Bill Scanner'],
        },
        {
          ...billRest,
          toolDetails: buildToolDetails(billMeta),
          label: 'Billing & CRM MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Customers', 'Employee Log', 'Transactions', 'Invoicing'],
        },
        {
          ...restockRest,
          toolDetails: buildToolDetails(restockMeta),
          label: 'Restock & Suppliers MCP Container',
          connectedWorkspaces: ['Dashboard', 'Assistant', 'Suppliers', 'CCTV Floor'],
        },
      ],
    };

    return c.json(snapshot);
  });

  router.post('/api/system/ping-mcp', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as { server?: McpServerName };
    const server = body.server || 'inventory_mcp';
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `ping_${Date.now()}`;

    const toolMap: Record<McpServerName, string> = {
      inventory_mcp: 'list_inventory',
      billing_khata_mcp: 'get_khata_ledger',
      restock_mcp: 'list_suppliers',
    };
    const outcome = await mcp.callTool(server, toolMap[server], {}, { traceId, mode: aiStatus.mode });
    return c.json({
      ok: true,
      server,
      tool: toolMap[server],
      latencyMs: outcome.trace.latencyMs,
      summary: outcome.summary,
    });
  });

  router.post('/api/system/invoke-mcp', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as {
      server?: string;
      tool?: string;
      args?: Record<string, unknown>;
    };

    const server = body.server as McpServerName | undefined;
    const tool = String(body.tool || '').trim();
    if (!server || !VALID_MCP_SERVERS.has(server)) {
      return c.json(
        { error: 'Valid server required (inventory_mcp, billing_khata_mcp, restock_mcp).' },
        400
      );
    }
    if (!tool) {
      return c.json({ error: 'Tool name is required.' }, 400);
    }

    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `invoke_${Date.now()}`;
    const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {};

    try {
      const outcome = await mcp.callTool(server, tool, args, { traceId, mode: aiStatus.mode });
      return c.json({
        ok: true,
        server,
        tool,
        latencyMs: outcome.trace.latencyMs,
        summary: outcome.summary,
        data: outcome.data,
        sqliteDiff: outcome.sqliteDiff,
        trace: outcome.trace,
      });
    } catch (err) {
      return c.json(
        {
          ok: false,
          server,
          tool,
          error: sanitizeAttemptReason(err),
        },
        400
      );
    }
  });

  router.post('/api/admin/database/wipe', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      pin?: string;
      confirm?: string;
      wipeShopProfile?: boolean;
    };
    const authErr = verifyAdminPin(c, body, true);
    if (authErr) {
      return c.json({ error: authErr }, 403);
    }
    const db = ctx.getDbRaw(c);
    await db.wipeAllData({ includeShopProfile: Boolean(body.wipeShopProfile) });
    clearTraceHistory();
    return c.json({
      ok: true,
      state: 'wiped',
      message:
        'Store database wiped clean. Intentionally empty mode is active until you seed or add items.',
    });
  });

  router.post('/api/admin/database/seed', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      pin?: string;
      confirm?: string;
      mode?: 'reset' | 'topup';
      preserveShopProfile?: boolean;
    };
    const authErr = verifyAdminPin(c, body, true);
    if (authErr) {
      return c.json({ error: authErr }, 403);
    }
    const db = ctx.getDbRaw(c);
    if (body.mode === 'topup') {
      const counts = await db.topUpDemoData();
      return c.json({
        ok: true,
        state: 'seeded',
        counts,
        message: 'Demo showcase records topped up without removing your custom data.',
      });
    }
    await db.resetDemoData({ preserveShopProfile: body.preserveShopProfile !== false });
    clearTraceHistory();
    return c.json({
      ok: true,
      state: 'seeded',
      message:
        'Demo database reset with 30 retail SKUs, 10 customer accounts, 6 suppliers, and 14 days of showcase transactions.',
    });
  });

  router.post('/api/demo/reset', async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as {
      pin?: string;
      confirm?: string;
      preserveShopProfile?: boolean;
    };
    const authErr = verifyAdminPin(c, body, false);
    if (authErr) {
      return c.json({ error: authErr }, 403);
    }
    const db = ctx.getDbRaw(c);
    await db.resetDemoData({ preserveShopProfile: body.preserveShopProfile !== false });
    clearTraceHistory();
    return c.json({
      ok: true,
      state: 'seeded',
      message:
        'Demo SQLite database reset with 30 retail SKUs, 10 customer accounts, 6 suppliers, and 14 days of showcase transactions.',
    });
  });

  return router;
}
