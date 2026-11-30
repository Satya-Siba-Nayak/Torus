import { Hono } from 'hono';
import {
  addDaysIso,
  defaultSkuBarcode,
  extractInclusiveGst,
  roundMoney,
  type BatchDeduction,
  type InvoiceRecord,
  type KhataCustomer,
  type McpTraceEvent,
  type SalesOrderLine,
  type SkuRecord,
  type TransactionLineItem,
  type TransactionRecord,
} from '@torus/shared';
import { loadCctvSnapshot, runCctvScan, setCctvAlertStatus } from '../addons/cctv.js';
import {
  addEmployee,
  loadFridges,
  loadStaff,
  punchEmployee,
  readFridgeSensors,
  registerFridge,
  setFridgeDoor,
} from '../addons/shop-ops.js';
import type { AppBindings, AppRouteContext } from './context.js';

export function createAddonRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.get('/api/addons/cctv', async (c) => {
    const db = await ctx.getDb(c);
    return c.json(await loadCctvSnapshot(db));
  });

  router.post('/api/addons/cctv/scan', async (c) => {
    const db = await ctx.getDb(c);
    const result = await runCctvScan(db);
    const snapshot = await loadCctvSnapshot(db);
    return c.json({ ok: true, ...result, snapshot });
  });

  router.post('/api/addons/cctv/alerts/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { status?: string };
    const status = body.status === 'cleared' ? 'cleared' : 'dismissed';
    const alert = await setCctvAlertStatus(db, id, status);
    if (!alert) return c.json({ ok: false, error: 'Alert not found' }, 404);
    return c.json({ ok: true, alert, snapshot: await loadCctvSnapshot(db) });
  });

  router.get('/api/addons/staff', async (c) => {
    const db = await ctx.getDb(c);
    return c.json(await loadStaff(db));
  });

  router.post('/api/addons/staff', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; role?: string };
    try {
      return c.json({ ok: true, ...(await addEmployee(db, body.name || '', body.role || 'Staff')) });
    } catch (err) {
      return c.json(
        { ok: false, error: err instanceof Error ? err.message : 'Could not add employee' },
        400
      );
    }
  });

  router.post('/api/addons/staff/:id/punch', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as { action?: string };
    const action = body.action === 'out' ? 'out' : 'in';
    const board = await punchEmployee(db, Number(c.req.param('id')), action);
    if (!board) return c.json({ ok: false, error: 'Employee not found' }, 404);
    return c.json({ ok: true, ...board });
  });

  router.get('/api/addons/fridges', async (c) => {
    const db = await ctx.getDb(c);
    return c.json({ fridges: await loadFridges(db) });
  });

  router.post('/api/addons/fridges', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      location?: string;
      kind?: string;
    };
    const kind = body.kind === 'deep_freezer' || body.kind === 'chiller' ? body.kind : 'freezer';
    try {
      const fridges = await registerFridge(db, {
        name: body.name || '',
        location: body.location,
        kind,
      });
      return c.json({ ok: true, fridges });
    } catch (err) {
      return c.json({ ok: false, error: err instanceof Error ? err.message : 'Could not pair unit' }, 400);
    }
  });

  router.post('/api/addons/fridges/read', async (c) => {
    const db = await ctx.getDb(c);
    return c.json({ ok: true, fridges: await readFridgeSensors(db) });
  });

  router.post('/api/addons/fridges/:id/door', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as { open?: boolean };
    const fridges = await setFridgeDoor(db, Number(c.req.param('id')), Boolean(body.open));
    if (!fridges) return c.json({ ok: false, error: 'Fridge not found' }, 404);
    return c.json({ ok: true, fridges });
  });

  router.post('/api/addons/scanner/enable', async (c) => {
    const db = await ctx.getDb(c);
    const rows = await db.all<{ id: number; barcode: string | null }>(
      "SELECT id, barcode FROM skus WHERE barcode IS NULL OR TRIM(barcode) = ''"
    );
    for (const row of rows) {
      await db.run('UPDATE skus SET barcode = ? WHERE id = ?', [defaultSkuBarcode(row.id), row.id]);
    }
    return c.json({ ok: true, assigned: rows.length });
  });

  // --- QR & Barcode Scanner POS Auto-Billing Addon ---
  router.post('/api/addons/scanner/checkout', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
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
    const prepared: Array<{ sku: SkuRecord; qty: number }> = [];

    for (const ri of rawItems) {
      let sku: SkuRecord | undefined;
      if (ri.sku_id) {
        sku = allSkus.find((s) => s.id === Number(ri.sku_id));
      } else if (ri.code) {
        const cleanCode = String(ri.code).trim().toLowerCase();
        sku = allSkus.find((s) => {
          const ean = `89010000${String(s.id).padStart(5, '0')}`;
          return (
            s.sku_code.toLowerCase() === cleanCode ||
            String(s.barcode || '').trim().toLowerCase() === cleanCode ||
            ean === cleanCode ||
            s.name.toLowerCase().includes(cleanCode) ||
            s.hinglish_aliases.some((a) => a.toLowerCase() === cleanCode)
          );
        });
      }
      if (!sku) continue;

      const qty = Math.max(1, Number(ri.qty || 1));
      const available = Math.max(0, Number(sku.total_stock) || 0);
      if (qty > available + 1e-9) {
        return c.json(
          {
            error:
              available <= 0
                ? `${sku.name} is out of stock`
                : `Only ${available} ${sku.base_unit} of ${sku.name} left`,
          },
          409
        );
      }
      prepared.push({ sku, qty });
    }

    if (prepared.length === 0) {
      return c.json({ error: 'No matching inventory products found for scanned codes.' }, 404);
    }

    for (const { sku, qty } of prepared) {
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
      const orderNo = `SO-POS-${Date.now().toString().slice(-8)}`;
      const isPaidNow = paymentMode !== 'sale_khata';
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
      const dueDate = addDaysIso(isPaidNow ? 0 : 7);
      const orderRes = await db.run(
        `INSERT INTO sales_orders (order_number, customer_id, customer_name, status, items_json, subtotal, tax_amount, total_amount, notes)
         VALUES (?, ?, ?, 'invoiced', ?, ?, ?, ?, ?)`,
        [
          orderNo,
          body.customer_id ?? null,
          customerName || 'Walk-in Customer',
          JSON.stringify(invoiceLines),
          subtotal,
          roundMoney(cgst + sgst),
          total,
          'Barcode POS checkout',
        ]
      );
      const invRes = await db.run(
        `INSERT INTO invoices (invoice_number, sales_order_id, customer_id, customer_name, status, items_json, subtotal, cgst_amount, sgst_amount, total_amount, amount_paid, due_date, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invNo,
          orderRes.lastInsertRowid,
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
        sales_order_id: orderRes.lastInsertRowid,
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

  return router;
}
