import { Hono } from 'hono';
import type { DbAdapter } from '@torus/db';
import {
  addDaysIso,
  defaultSkuBarcode,
  isColdChainProduct,
  resolveGstForProduct,
  roundMoney,
  roundQty,
} from '@torus/shared';
import type { AppBindings, AppRouteContext } from './context.js';

async function resolveOrCreateSupplierId(db: DbAdapter, preferredId?: number): Promise<number> {
  if (preferredId && Number(preferredId) > 0) {
    const found = await db.get<{ id: number }>('SELECT id FROM suppliers WHERE id = ?', [
      Number(preferredId),
    ]);
    if (found) return found.id;
  }
  const first = await db.get<{ id: number }>('SELECT id FROM suppliers ORDER BY id ASC LIMIT 1');
  if (first) return first.id;

  const created = await db.run(
    `INSERT INTO suppliers (name, contact_name, whatsapp_phone, category, lead_time_days)
     VALUES ('Default Wholesale Supplier', 'Desk', '+910000000000', 'General Wholesale', 1)`
  );
  return created.lastInsertRowid;
}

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
    const supplierId = await resolveOrCreateSupplierId(db, body.supplier_id);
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

    await db.run('UPDATE skus SET barcode = ? WHERE id = ?', [
      defaultSkuBarcode(res.lastInsertRowid),
      res.lastInsertRowid,
    ]);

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
      barcode: defaultSkuBarcode(res.lastInsertRowid),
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

    let appliedDelta = delta;
    let unremovedRemainder = 0;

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
      let actualRemoved = 0;
      const MAX_RETRIES = 5;
      for (let attempt = 0; attempt < MAX_RETRIES && toRemove > 0; attempt++) {
        const batches = await db.all<{ id: number; qty_remaining: number }>(
          'SELECT id, qty_remaining FROM inventory_batches WHERE sku_id = ? AND qty_remaining > 0 ORDER BY expiry_date ASC, id ASC',
          [sku.id]
        );
        if (batches.length === 0) break;
        let hadContention = false;
        for (const b of batches) {
          if (toRemove <= 0) break;
          const avail = roundQty(Number(b.qty_remaining));
          if (avail <= 0) continue;
          const take = roundQty(Math.min(avail, toRemove));
          if (take <= 0) continue;
          const updateRes = await db.run(
            'UPDATE inventory_batches SET qty_remaining = ROUND(qty_remaining - ?, 4) WHERE id = ? AND qty_remaining >= ?',
            [take, b.id, take]
          );
          if (updateRes.changes !== 1) {
            hadContention = true;
            break;
          }
          actualRemoved = roundQty(actualRemoved + take);
          toRemove = roundQty(toRemove - take);
        }
        if (!hadContention) break;
      }
      appliedDelta = actualRemoved > 0 ? -actualRemoved : 0;
      unremovedRemainder = toRemove;
    }

    const moveType = body.move_type || (delta < 0 ? 'adjustment' : 'receipt');
    const ref = `WH/${moveType === 'scrap' ? 'SCRAP' : 'ADJ'}/${Math.floor(100 + Math.random() * 900)}`;
    if (appliedDelta !== 0) {
      await db.run(
        `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ref,
          moveType,
          sku.id,
          sku.name,
          appliedDelta,
          appliedDelta > 0 ? 'Inventory Adjustment' : 'Main Store',
          appliedDelta > 0 ? 'Main Store' : moveType === 'scrap' ? 'Scrap / Expired' : 'Inventory Loss',
          body.reason || 'Manual inventory adjustment',
        ]
      );
    }

    const remainderNote =
      unremovedRemainder > 0
        ? ` (${unremovedRemainder} requested could not be removed — insufficient batch stock)`
        : '';

    return c.json({
      ok: true,
      reference: ref,
      applied_delta: appliedDelta,
      unremoved_remainder: unremovedRemainder,
      summary: `Adjusted ${sku.name} by ${appliedDelta > 0 ? '+' : ''}${appliedDelta}${remainderNote}`,
    });
  });

  router.patch('/api/inventory/skus/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id || id <= 0) return c.json({ error: 'Invalid SKU id.' }, 400);

    const existing = await db.get<Record<string, unknown>>('SELECT * FROM skus WHERE id = ?', [id]);
    if (!existing) return c.json({ error: 'Product not found.' }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      category?: string;
      selling_price?: number;
      cost_price?: number;
      gst_rate?: number;
      hsn_code?: string;
      reorder_point?: number;
      base_unit?: string;
      supplier_id?: number;
      barcode?: string;
      fridge_id?: number | null;
    };

    let nextSupplierId = Number(existing.supplier_id);
    if (body.supplier_id !== undefined) {
      const candidateSup = Number(body.supplier_id);
      if (!Number.isFinite(candidateSup) || candidateSup <= 0) {
        return c.json({ error: 'Select a valid supplier.' }, 400);
      }
      const sup = await db.get<{ id: number }>('SELECT id FROM suppliers WHERE id = ?', [candidateSup]);
      if (!sup) return c.json({ error: 'Supplier not found.' }, 404);
      nextSupplierId = candidateSup;
    }

    let barcode: string | undefined;
    if (body.barcode !== undefined) {
      barcode = String(body.barcode).trim();
      if (barcode) {
        const clash = await db.get<{ id: number }>(
          'SELECT id FROM skus WHERE barcode = ? AND id <> ?',
          [barcode, id]
        );
        if (clash) {
          return c.json({ error: 'That barcode is already assigned to another product.' }, 409);
        }
      }
    }

    let fridgeId: number | null | undefined;
    if (body.fridge_id !== undefined) {
      const catForColdCheck =
        body.category !== undefined && String(body.category).trim()
          ? String(body.category).trim()
          : String(existing.category);
      const nameForColdCheck =
        body.name !== undefined && String(body.name).trim()
          ? String(body.name).trim()
          : String(existing.name);
      if (!isColdChainProduct(catForColdCheck, nameForColdCheck)) {
        return c.json({ error: 'Only cold-chain products can be assigned to a fridge.' }, 400);
      }
      fridgeId = body.fridge_id === null ? null : Number(body.fridge_id);
      if (fridgeId !== null) {
        if (!Number.isFinite(fridgeId) || fridgeId <= 0) {
          return c.json({ error: 'Choose a fridge.' }, 400);
        }
        const fridge = await db.get<{ id: number }>('SELECT id FROM fridges WHERE id = ?', [fridgeId]);
        if (!fridge) return c.json({ error: 'Fridge not found.' }, 404);
      }
    }

    const nextName =
      body.name !== undefined && String(body.name).trim()
        ? String(body.name).trim()
        : String(existing.name);
    const nextCategory =
      body.category !== undefined && String(body.category).trim()
        ? String(body.category).trim()
        : String(existing.category);
    const nextBaseUnit =
      body.base_unit !== undefined && String(body.base_unit).trim()
        ? String(body.base_unit).trim()
        : String(existing.base_unit);
    const nextSellingPrice =
      body.selling_price !== undefined && Number.isFinite(Number(body.selling_price))
        ? roundMoney(Math.max(0.01, Number(body.selling_price)))
        : Number(existing.selling_price);
    const nextCostPrice =
      body.cost_price !== undefined && Number.isFinite(Number(body.cost_price))
        ? roundMoney(Math.max(0, Number(body.cost_price)))
        : Number(existing.cost_price);
    const nextReorderPoint =
      body.reorder_point !== undefined && Number.isFinite(Number(body.reorder_point))
        ? roundQty(Math.max(0, Number(body.reorder_point)))
        : Number(existing.reorder_point);

    const gstDefault = resolveGstForProduct(nextCategory, nextName);
    const nextGstRate =
      body.gst_rate !== undefined && Number.isFinite(Number(body.gst_rate))
        ? Math.max(0, Number(body.gst_rate))
        : existing.gst_rate !== undefined && existing.gst_rate !== null
          ? Number(existing.gst_rate)
          : gstDefault.gst_rate;

    let nextHsnCode =
      body.hsn_code !== undefined ? String(body.hsn_code).trim() : String(existing.hsn_code || '');
    // Ensure custom gst_rate persists across fetchEnrichedInventory's hasCustomHsn check
    if (body.gst_rate !== undefined && !nextHsnCode) {
      nextHsnCode = gstDefault.hsn_code;
    }

    let nextAliases: string[] = [];
    try {
      nextAliases = JSON.parse(String(existing.hinglish_aliases || '[]'));
    } catch {
      nextAliases = [];
    }
    if (body.name !== undefined && nextName !== String(existing.name)) {
      nextAliases = Array.from(
        new Set([
          ...nextAliases,
          nextName.toLowerCase(),
          ...nextName
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 3),
        ])
      );
    }

    await db.run(
      `UPDATE skus
       SET name = ?, hinglish_aliases = ?, category = ?, base_unit = ?, selling_price = ?, cost_price = ?, gst_rate = ?, hsn_code = ?, reorder_point = ?, supplier_id = ?
       WHERE id = ?`,
      [
        nextName,
        JSON.stringify(nextAliases),
        nextCategory,
        nextBaseUnit,
        nextSellingPrice,
        nextCostPrice,
        nextGstRate,
        nextHsnCode,
        nextReorderPoint,
        nextSupplierId,
        id,
      ]
    );

    if (barcode !== undefined) {
      await db.run('UPDATE skus SET barcode = ? WHERE id = ?', [barcode, id]);
    }
    if (fridgeId !== undefined) {
      await db.run('UPDATE skus SET fridge_id = ? WHERE id = ?', [fridgeId, id]);
    }

    const updated = await db.get<Record<string, unknown>>('SELECT * FROM skus WHERE id = ?', [id]);
    return c.json({
      ok: true,
      id,
      barcode: barcode === undefined ? undefined : barcode || defaultSkuBarcode(id),
      fridge_id: fridgeId === undefined ? undefined : fridgeId,
      sku: updated,
      summary: `Updated SKU ${nextName}`,
    });
  });

  router.patch('/api/inventory/batches/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id || id <= 0) return c.json({ error: 'Invalid batch id.' }, 400);

    const existing = await db.get<Record<string, unknown>>(
      `SELECT b.*, s.name AS sku_name
       FROM inventory_batches b
       LEFT JOIN skus s ON s.id = b.sku_id
       WHERE b.id = ?`,
      [id]
    );
    if (!existing) return c.json({ error: 'Batch not found.' }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      qty_remaining?: number;
      expiry_date?: string;
      cost_price?: number;
      notes?: string;
    };

    const prevQty = roundQty(Number(existing.qty_remaining));
    const nextQty =
      body.qty_remaining !== undefined && Number.isFinite(Number(body.qty_remaining))
        ? roundQty(Math.max(0, Number(body.qty_remaining)))
        : prevQty;
    const nextExpiry =
      body.expiry_date !== undefined && String(body.expiry_date).trim()
        ? String(body.expiry_date).trim()
        : String(existing.expiry_date);
    const nextCost =
      body.cost_price !== undefined && Number.isFinite(Number(body.cost_price))
        ? roundMoney(Math.max(0, Number(body.cost_price)))
        : Number(existing.cost_price);
    const nextNotes =
      body.notes !== undefined
        ? body.notes
          ? String(body.notes).trim()
          : null
        : existing.notes
          ? String(existing.notes)
          : null;

    await db.run(
      `UPDATE inventory_batches
       SET qty_remaining = ?, expiry_date = ?, cost_price = ?, notes = ?
       WHERE id = ?`,
      [nextQty, nextExpiry, nextCost, nextNotes, id]
    );

    const qtyDelta = roundQty(nextQty - prevQty);
    if (qtyDelta !== 0) {
      const ref = `WH/ADJ/${String(existing.batch_code)}`;
      await db.run(
        `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
         VALUES (?, 'adjustment', ?, ?, ?, ?, ?, ?)`,
        [
          ref,
          Number(existing.sku_id),
          String(existing.sku_name || `SKU #${existing.sku_id}`),
          qtyDelta,
          qtyDelta > 0 ? 'Inventory Adjustment' : 'Main Store',
          qtyDelta > 0 ? 'Main Store' : 'Inventory Adjustment',
          nextNotes || `Batch ${existing.batch_code} updated (${prevQty} → ${nextQty})`,
        ]
      );
    }

    const updated = await db.get<Record<string, unknown>>(
      'SELECT * FROM inventory_batches WHERE id = ?',
      [id]
    );
    return c.json({
      ok: true,
      batch: updated,
      qty_delta: qtyDelta,
      summary: `Updated batch ${existing.batch_code}`,
    });
  });

  return router;
}
