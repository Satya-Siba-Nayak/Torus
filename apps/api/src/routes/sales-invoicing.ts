import { Hono } from 'hono';
import type { DbAdapter } from '@torus/db';
import {
  addDaysIso,
  extractInclusiveGst,
  resolveGstForProduct,
  roundMoney,
  roundQty,
  type SalesOrderLine,
} from '@torus/shared';
import type { AppBindings, AppRouteContext } from './context.js';

async function buildGstOrderLines(
  db: DbAdapter,
  rawItems: Array<{ sku_id: number; qty: number }>
): Promise<{ lines: SalesOrderLine[]; invalidCount: number }> {
  const lines: SalesOrderLine[] = [];
  let invalidCount = 0;
  for (const ri of rawItems) {
    const skuId = Number(ri?.sku_id);
    const rawQty = Number(ri?.qty);
    if (!Number.isInteger(skuId) || skuId <= 0 || !Number.isFinite(rawQty) || rawQty <= 0) {
      invalidCount++;
      continue;
    }
    const sku = await db.get<{
      id: number;
      name: string;
      category: string;
      base_unit: string;
      selling_price: number;
      gst_rate?: number | null;
      hsn_code?: string | null;
    }>('SELECT id, name, category, base_unit, selling_price, gst_rate, hsn_code FROM skus WHERE id = ?', [
      skuId,
    ]);
    if (!sku) {
      invalidCount++;
      continue;
    }
    const qty = roundQty(rawQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      invalidCount++;
      continue;
    }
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
  return { lines, invalidCount };
}

export function createSalesInvoicingRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.post('/api/sales/orders', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as {
      customer_id?: number | null;
      customer_name?: string;
      items?: Array<{ sku_id: number; qty: number }>;
      notes?: string;
    };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) return c.json({ error: 'Add at least one line item.' }, 400);

    const { lines, invalidCount } = await buildGstOrderLines(db, rawItems);
    if (invalidCount > 0 || lines.length === 0) {
      return c.json({ error: 'Invalid or unknown SKU in order items.' }, 400);
    }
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

  router.post('/api/sales/orders/:id/confirm', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    const order = await db.get<Record<string, unknown>>('SELECT * FROM sales_orders WHERE id = ?', [id]);
    if (!order) return c.json({ error: 'Sales order not found' }, 404);
    if (order.status !== 'quotation') return c.json({ ok: true, message: 'Already confirmed' });

    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `so_confirm_${id}_${Date.now()}`;

    const items = JSON.parse(String(order.items_json || '[]')) as SalesOrderLine[];
    const shortfalls: Array<{
      sku_id: number;
      sku_name: string;
      requested: number;
      actual_deducted: number;
      shortfall: number;
      unit: string;
    }> = [];

    for (const item of items) {
      const dedRes = await mcp.callTool<{
        actual_deducted: number;
        shortfall: number;
        base_unit?: string;
      }>(
        'inventory_mcp',
        'deduct_stock_fefo',
        { sku_id: item.sku_id, quantity: item.qty, unit: item.unit, prefer_newest_batch: false },
        { traceId, mode: aiStatus.mode }
      );
      const actualDeducted = roundQty(Number(dedRes.data?.actual_deducted ?? 0));
      const shortfall = roundQty(Number(dedRes.data?.shortfall ?? 0));

      if (actualDeducted > 0) {
        await db.run(
          `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
           VALUES (?, 'delivery', ?, ?, ?, 'Main Store', ?, ?)`,
          [
            String(order.order_number),
            item.sku_id,
            item.sku_name,
            -actualDeducted,
            String(order.customer_name),
            shortfall > 0
              ? `Sales Order confirmed (partial: ${actualDeducted}/${item.qty}, short ${shortfall})`
              : 'Sales Order confirmed',
          ]
        );
      }

      if (shortfall > 0) {
        shortfalls.push({
          sku_id: item.sku_id,
          sku_name: item.sku_name,
          requested: item.qty,
          actual_deducted: actualDeducted,
          shortfall,
          unit: dedRes.data?.base_unit || item.unit,
        });
      }
    }

    await db.run("UPDATE sales_orders SET status = 'confirmed' WHERE id = ?", [id]);
    const shortfallNote =
      shortfalls.length > 0
        ? ` (shortfall: ${shortfalls.map((s) => `${s.sku_name} short by ${s.shortfall} ${s.unit}`).join(', ')})`
        : '';
    return c.json({
      ok: true,
      ...(shortfalls.length > 0 ? { shortfalls } : {}),
      summary: `Confirmed ${order.order_number} and deducted FEFO inventory via inventory_mcp${shortfallNote}`,
    });
  });

  router.post('/api/sales/orders/:id/invoice', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    const outcome = await db.runInTransaction(async () => {
      const order = await db.get<Record<string, unknown>>('SELECT * FROM sales_orders WHERE id = ?', [id]);
      if (!order) return { status: 404 as const };

      const existingInvoice = await db.get<{ id: number; invoice_number: string }>(
        'SELECT id, invoice_number FROM invoices WHERE sales_order_id = ?',
        [id]
      );
      if (existingInvoice) {
        return {
          status: 409 as const,
          id: Number(existingInvoice.id),
          invoice_number: String(existingInvoice.invoice_number),
        };
      }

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
      return { status: 200 as const, id: res.lastInsertRowid, invoice_number: invNo };
    });

    if (outcome.status === 404) return c.json({ error: 'Sales order not found' }, 404);
    if (outcome.status === 409) {
      return c.json(
        {
          error: 'An invoice already exists for this sales order.',
          id: outcome.id,
          invoice_number: outcome.invoice_number,
        },
        409
      );
    }
    return c.json({
      ok: true,
      id: outcome.id,
      invoice_number: outcome.invoice_number,
      summary: `Created GST Invoice ${outcome.invoice_number}`,
    });
  });

  router.post('/api/invoices', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as {
      customer_id?: number | null;
      customer_name?: string;
      items?: Array<{ sku_id: number; qty: number }>;
      due_days?: number;
      deduct_stock?: boolean;
    };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (rawItems.length === 0) return c.json({ error: 'Add at least one product to invoice.' }, 400);

    const { lines, invalidCount } = await buildGstOrderLines(db, rawItems);
    if (invalidCount > 0 || lines.length === 0) {
      return c.json({ error: 'Invalid or unknown SKU in invoice items.' }, 400);
    }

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

  router.post('/api/invoices/:id/pay', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    const inv = await db.get<Record<string, unknown>>('SELECT * FROM invoices WHERE id = ?', [id]);
    if (!inv) return c.json({ error: 'Invoice not found' }, 404);
    if (inv.status === 'paid') return c.json({ ok: true, summary: 'Already paid' });

    const body = (await c.req.json().catch(() => ({}))) as {
      payment_method?: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
    };
    const validMethods = new Set(['Cash', 'UPI', 'Card', 'Bank Transfer']);
    const paymentMethod: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' =
      body.payment_method && validMethods.has(body.payment_method) ? body.payment_method : 'UPI';
    const txType = paymentMethod === 'Cash' ? 'sale_cash' : 'sale_upi';

    const total = roundMoney(Number(inv.total_amount));
    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);

    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    await mcp.callTool(
      'billing_khata_mcp',
      'create_bill_entry',
      {
        tx_type: txType,
        customer_id:
          inv.customer_id !== null && inv.customer_id !== undefined ? Number(inv.customer_id) : null,
        customer_name: String(inv.customer_name),
        summary: `Invoice ${inv.invoice_number} paid by ${inv.customer_name} (via ${paymentMethod})`,
        items: JSON.parse(String(inv.items_json || '[]')),
        override_total: total,
      },
      { traceId: `inv_pay_${id}_${Date.now()}`, mode: aiStatus.mode }
    );

    await db.run("UPDATE invoices SET status = 'paid', amount_paid = ?, paid_at = ? WHERE id = ?", [
      total,
      nowIso,
      id,
    ]);

    return c.json({
      ok: true,
      payment_method: paymentMethod,
      summary: `Marked ${inv.invoice_number} as Paid (₹${total} via ${paymentMethod})`,
    });
  });

  return router;
}
