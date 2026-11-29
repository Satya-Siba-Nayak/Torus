import { Hono } from 'hono';
import { addDaysIso, resolveGstForProduct, roundMoney, roundQty } from '@torus/shared';
import type { AppBindings, AppRouteContext } from './context.js';

export function createInventoryRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.post('/api/inventory/skus', async (c) => {
    const db = await ctx.getDb(c);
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

  router.post('/api/inventory/adjust', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as {
      sku_id?: number;
      qty_delta?: number;
      move_type?: 'adjustment' | 'scrap' | 'receipt';
      reason?: string;
      expiry_date?: string;
    };
    const skuId = Number(body.sku_id || 0);
    const delta = roundQty(Number(body.qty_delta || 0));
    if (!skuId || delta === 0) {
      return c.json({ error: 'Valid sku_id and non-zero qty_delta required.' }, 400);
    }

    const sku = await db.get<{
      id: number;
      name: string;
      cost_price: number;
      default_shelf_life_days: number;
    }>('SELECT id, name, cost_price, default_shelf_life_days FROM skus WHERE id = ?', [skuId]);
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

    return c.json({
      ok: true,
      reference: ref,
      summary: `Adjusted ${sku.name} by ${delta > 0 ? '+' : ''}${delta}`,
    });
  });

  return router;
}
