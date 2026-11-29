import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import type { DbAdapter } from '@torus/db';
import {
  addDaysIso,
  CATEGORY_SHELF_LIFE_DEFAULTS,
  normalizeIndianUnit,
  defaultSkuBarcode,
  isColdChainProduct,
  resolveGstForProduct,
  roundMoney,
  roundQty,
  type BatchDeduction,
  type InventoryBatch,
  type SkuRecord,
  type SqliteDiffEntry,
} from '@torus/shared';

interface RawSkuRow {
  id: number;
  sku_code: string;
  name: string;
  hinglish_aliases: string;
  category: string;
  base_unit: string;
  selling_price: number;
  cost_price: number;
  gst_rate?: number | null;
  hsn_code?: string | null;
  barcode?: string | null;
  fridge_id?: number | null;
  reorder_point: number;
  reorder_qty: number;
  default_shelf_life_days: number;
  units_per_patta: number | null;
  units_per_peti: number | null;
  supplier_id: number;
  supplier_name?: string;
  last_sold_at: string | null;
}

interface RawBatchRow {
  id: number;
  sku_id: number;
  batch_code: string;
  qty_remaining: number;
  qty_initial: number;
  cost_price: number;
  received_at: string;
  expiry_date: string;
  source: string;
  notes: string | null;
}

function daysBetweenToday(isoDate: string): number {
  const today = new Date();
  const todayMidnight = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((target - todayMidnight) / 86400000);
}

function daysSinceTimestamp(ts: string | null): number {
  if (!ts) return 999;
  const parsed = new Date(ts.includes('T') ? ts : `${ts.replace(' ', 'T')}Z`).getTime();
  if (Number.isNaN(parsed)) return 999;
  return Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
}

async function fetchEnrichedInventory(db: DbAdapter): Promise<SkuRecord[]> {
  const skus = await db.all<RawSkuRow>(`
    SELECT s.*, sup.name AS supplier_name
    FROM skus s
    LEFT JOIN suppliers sup ON sup.id = s.supplier_id
    ORDER BY s.id ASC
  `);
  const batches = await db.all<RawBatchRow>(`
    SELECT * FROM inventory_batches
    WHERE qty_remaining > 0
    ORDER BY expiry_date ASC, received_at ASC, id ASC
  `);

  const batchMap = new Map<number, InventoryBatch[]>();
  for (const b of batches) {
    const enriched: InventoryBatch = {
      ...b,
      qty_remaining: roundQty(Number(b.qty_remaining)),
      qty_initial: roundQty(Number(b.qty_initial)),
      cost_price: Number(b.cost_price),
      days_to_expiry: daysBetweenToday(b.expiry_date),
    };
    const arr = batchMap.get(b.sku_id) ?? [];
    arr.push(enriched);
    batchMap.set(b.sku_id, arr);
  }

  return skus.map((s) => {
    const skuBatches = batchMap.get(s.id) ?? [];
    const totalStock = roundQty(skuBatches.reduce((sum, b) => sum + b.qty_remaining, 0));
    const idleDays = daysSinceTimestamp(s.last_sold_at);
    const hasExpiringTomorrow = skuBatches.some(
      (b) => b.qty_remaining > 0 && (b.days_to_expiry ?? 99) <= 1
    );
    let aliases: string[] = [];
    try {
      aliases = JSON.parse(s.hinglish_aliases);
    } catch {
      aliases = [];
    }
    const gstMeta = resolveGstForProduct(s.category, s.name);
    const hasCustomHsn = Boolean(s.hsn_code && String(s.hsn_code).trim().length > 0);
    return {
      id: s.id,
      sku_code: s.sku_code,
      name: s.name,
      hinglish_aliases: aliases,
      category: s.category,
      base_unit: s.base_unit,
      selling_price: Number(s.selling_price),
      cost_price: Number(s.cost_price),
      gst_rate: hasCustomHsn && s.gst_rate !== undefined && s.gst_rate !== null
        ? Number(s.gst_rate)
        : gstMeta.gst_rate,
      hsn_code: hasCustomHsn ? String(s.hsn_code) : gstMeta.hsn_code,
      barcode: String(s.barcode || '').trim() || defaultSkuBarcode(s.id),
      fridge_id: s.fridge_id != null && Number(s.fridge_id) > 0 ? Number(s.fridge_id) : null,
      reorder_point: Number(s.reorder_point),
      reorder_qty: Number(s.reorder_qty),
      default_shelf_life_days: Number(s.default_shelf_life_days),
      units_per_patta: s.units_per_patta !== null ? Number(s.units_per_patta) : null,
      units_per_peti: s.units_per_peti !== null ? Number(s.units_per_peti) : null,
      supplier_id: s.supplier_id,
      supplier_name: s.supplier_name,
      last_sold_at: s.last_sold_at,
      total_stock: totalStock,
      is_low_stock: totalStock <= Number(s.reorder_point),
      is_dead_stock: totalStock > 0 && idleDays >= 30,
      has_expiring_tomorrow: hasExpiringTomorrow,
      batches: skuBatches,
    };
  });
}

function scoreSkuMatch(query: string, sku: SkuRecord): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const name = sku.name.toLowerCase();
  if (name === q || sku.sku_code.toLowerCase() === q) return 100;
  for (const alias of sku.hinglish_aliases) {
    const a = alias.toLowerCase();
    if (a === q) return 96;
    const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (a.length >= 3 && new RegExp(`\\b${escaped}\\b`, 'i').test(q)) {
      return 85 + Math.min(10, a.length / 2);
    }
    if (a.includes(q) && q.length >= 3) return 75;
  }
  if (name.includes(q)) return 80;
  const qTokens = q.split(/\s+/).filter((t) => t.length >= 2);
  let hits = 0;
  for (const token of qTokens) {
    if (name.includes(token) || sku.hinglish_aliases.some((a) => a.toLowerCase().includes(token))) {
      hits++;
    }
  }
  return qTokens.length > 0 ? Math.round((hits / qTokens.length) * 70) : 0;
}

async function resolveValidSupplierId(db: DbAdapter, preferredId?: number): Promise<number> {
  if (preferredId && preferredId > 0) {
    const found = await db.get<{ id: number }>('SELECT id FROM suppliers WHERE id = ?', [preferredId]);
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

async function createSkuInDb(
  db: DbAdapter,
  params: {
    name: string;
    category?: string;
    base_unit?: string;
    selling_price: number;
    cost_price?: number;
    reorder_point?: number;
    shelf_life_days?: number;
    supplier_id?: number;
  }
): Promise<{ sku: RawSkuRow; diff: SqliteDiffEntry }> {
  const cleanName = params.name.trim();
  const category = (params.category || 'Staples').trim() || 'Staples';
  const baseUnit = (params.base_unit || 'pack').trim() || 'pack';
  const sellingPrice = roundMoney(Math.max(1, Number(params.selling_price)));
  const costPrice = roundMoney(
    params.cost_price !== undefined && Number.isFinite(Number(params.cost_price))
      ? Math.max(0, Number(params.cost_price))
      : sellingPrice * 0.85
  );
  const reorderPoint =
    params.reorder_point !== undefined && Number.isFinite(Number(params.reorder_point))
      ? Math.max(0, Number(params.reorder_point))
      : 5;
  const shelfLife =
    params.shelf_life_days !== undefined && Number.isFinite(Number(params.shelf_life_days))
      ? Math.max(1, Number(params.shelf_life_days))
      : CATEGORY_SHELF_LIFE_DEFAULTS[category] ?? 180;
  const supplierId = await resolveValidSupplierId(db, params.supplier_id);
  const gstRule = resolveGstForProduct(category, cleanName);

  const prefix =
    cleanName
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'SKU';
  const skuCode = `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
  const aliases = Array.from(
    new Set([
      cleanName.toLowerCase(),
      ...cleanName
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2),
    ])
  );

  const res = await db.run(
    `INSERT INTO skus (sku_code, name, hinglish_aliases, category, base_unit, selling_price, cost_price, gst_rate, hsn_code, reorder_point, reorder_qty, default_shelf_life_days, supplier_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      skuCode,
      cleanName,
      JSON.stringify(aliases),
      category,
      baseUnit,
      sellingPrice,
      costPrice,
      gstRule.gst_rate,
      gstRule.hsn_code,
      reorderPoint,
      Math.max(2, reorderPoint * 2),
      shelfLife,
      supplierId,
    ]
  );

  const inserted = await db.get<RawSkuRow>('SELECT * FROM skus WHERE id = ?', [res.lastInsertRowid]);
  const skuRow: RawSkuRow = inserted ?? {
    id: res.lastInsertRowid,
    sku_code: skuCode,
    name: cleanName,
    hinglish_aliases: JSON.stringify(aliases),
    category,
    base_unit: baseUnit,
    selling_price: sellingPrice,
    cost_price: costPrice,
    gst_rate: gstRule.gst_rate,
    hsn_code: gstRule.hsn_code,
    reorder_point: reorderPoint,
    reorder_qty: Math.max(2, reorderPoint * 2),
    default_shelf_life_days: shelfLife,
    units_per_patta: null,
    units_per_peti: null,
    supplier_id: supplierId,
    last_sold_at: null,
  };

  return {
    sku: skuRow,
    diff: {
      table: 'skus',
      action: 'INSERT',
      rowKey: `id=${skuRow.id} (${skuRow.sku_code})`,
      before: null,
      after: {
        id: skuRow.id,
        sku_code: skuRow.sku_code,
        name: skuRow.name,
        category: skuRow.category,
        selling_price: skuRow.selling_price,
        gst_rate: gstRule.gst_rate,
        hsn_code: gstRule.hsn_code,
      },
    },
  };
}

export function createInventoryMcpServer(db: DbAdapter): McpServer {
  const server = new McpServer({
    name: 'inventory_mcp',
    version: '1.0.0',
  });

  server.tool(
    'list_inventory',
    'List all retail SKUs with FEFO-ordered batches, stock levels, expiry alerts, low-stock flags, and dead-stock flags.',
    {
      filter: z.enum(['all', 'low_stock', 'expiring', 'dead_stock']).optional(),
      category: z.string().optional(),
    },
    async ({ filter, category }) => {
      await db.ensureSeeded();
      let items = await fetchEnrichedInventory(db);
      if (category) {
        items = items.filter((s) => s.category.toLowerCase() === category.toLowerCase());
      }
      if (filter === 'low_stock') items = items.filter((s) => s.is_low_stock);
      if (filter === 'expiring') items = items.filter((s) => s.has_expiring_tomorrow);
      if (filter === 'dead_stock') items = items.filter((s) => s.is_dead_stock);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Loaded ${items.length} SKUs from inventory_mcp`,
              sqliteDiff: [],
              data: { count: items.length, skus: items },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'lookup_sku',
    'Search SKUs by Hinglish name, brand, or colloquial alias (e.g., "amul doodh", "cheeni", "ande", "maggi").',
    {
      query: z.string().min(1),
      limit: z.number().int().min(1).max(10).optional(),
    },
    async ({ query, limit }) => {
      await db.ensureSeeded();
      const all = await fetchEnrichedInventory(db);
      const ranked = all
        .map((sku) => ({ sku, score: scoreSkuMatch(query, sku) }))
        .filter((x) => x.score >= 35)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit ?? 5);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Matched ${ranked.length} SKU(s) for "${query}"`,
              sqliteDiff: [],
              data: { query, matches: ranked },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'deduct_stock_fefo',
    'Deduct inventory for a SKU using automatic FEFO (First-Expired, First-Out) or newest-batch override (e.g., "aaj wala doodh"). Supports colloquial Indian units (paav, darjan, patta, peti).',
    {
      sku_id: z.number().int().optional(),
      sku_query: z.string().optional(),
      quantity: z.number().positive(),
      unit: z.string().optional(),
      prefer_newest_batch: z.boolean().optional(),
    },
    async ({ sku_id, sku_query, quantity, unit, prefer_newest_batch }) => {
      await db.ensureSeeded();
      const all = await fetchEnrichedInventory(db);
      let targetSku: SkuRecord | undefined;

      if (sku_id !== undefined) {
        targetSku = all.find((s) => s.id === sku_id);
      } else if (sku_query) {
        const ranked = all
          .map((sku) => ({ sku, score: scoreSkuMatch(sku_query, sku) }))
          .sort((a, b) => b.score - a.score);
        if (ranked[0] && ranked[0].score >= 35) {
          targetSku = ranked[0].sku;
        }
      }

      if (!targetSku) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: `SKU not found for ${sku_id ?? sku_query ?? 'unknown'}`,
                sqliteDiff: [],
              }),
            },
          ],
        };
      }

      const unitConv = normalizeIndianUnit(quantity, unit, targetSku);
      const qtyNeeded = unitConv.baseQty;

      const orderClause = prefer_newest_batch
        ? 'ORDER BY expiry_date DESC, received_at DESC, id DESC'
        : 'ORDER BY expiry_date ASC, received_at ASC, id ASC';

      const MAX_RETRIES = 5;
      let available = 0;
      let remaining = qtyNeeded;
      const deductions: BatchDeduction[] = [];
      const sqliteDiff: SqliteDiffEntry[] = [];
      const strategy: 'FEFO' | 'NEWEST_OVERRIDE' = prefer_newest_batch ? 'NEWEST_OVERRIDE' : 'FEFO';

      for (let attempt = 0; attempt < MAX_RETRIES && remaining > 0; attempt++) {
        const batches = await db.all<RawBatchRow>(
          `SELECT * FROM inventory_batches WHERE sku_id = ? AND qty_remaining > 0 ${orderClause}`,
          [targetSku.id]
        );
        if (attempt === 0) {
          available = roundQty(batches.reduce((sum, b) => sum + Number(b.qty_remaining), 0));
        }
        if (batches.length === 0) break;

        let hadContention = false;
        for (const batch of batches) {
          if (remaining <= 0) break;
          const batchAvail = roundQty(Number(batch.qty_remaining));
          if (batchAvail <= 0) continue;
          const take = roundQty(Math.min(batchAvail, remaining));
          if (take <= 0) continue;

          const updateRes = await db.run(
            'UPDATE inventory_batches SET qty_remaining = ROUND(qty_remaining - ?, 4) WHERE id = ? AND qty_remaining >= ?',
            [take, batch.id, take]
          );
          if (updateRes.changes !== 1) {
            hadContention = true;
            break;
          }

          const nextRemaining = roundQty(batchAvail - take);
          sqliteDiff.push({
            table: 'inventory_batches',
            action: 'UPDATE',
            rowKey: `id=${batch.id} (${batch.batch_code})`,
            before: { qty_remaining: batchAvail, expiry_date: batch.expiry_date },
            after: { qty_remaining: nextRemaining, expiry_date: batch.expiry_date },
          });

          deductions.push({
            batch_id: batch.id,
            batch_code: batch.batch_code,
            sku_id: targetSku.id,
            qty_deducted: take,
            expiry_date: batch.expiry_date,
            strategy,
          });

          remaining = roundQty(remaining - take);
        }

        if (!hadContention) break;
      }

      const prevLastSold = targetSku.last_sold_at;
      const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.run('UPDATE skus SET last_sold_at = ? WHERE id = ?', [nowIso, targetSku.id]);
      sqliteDiff.push({
        table: 'skus',
        action: 'UPDATE',
        rowKey: `id=${targetSku.id} (${targetSku.sku_code})`,
        before: { last_sold_at: prevLastSold },
        after: { last_sold_at: nowIso },
      });

      const actualDeducted = roundQty(qtyNeeded - remaining);
      if (actualDeducted > 0) {
        const moveRef = `SALE-${targetSku.sku_code.split('-')[0]}-${Math.floor(1000 + Math.random() * 9000)}`;
        const moveRes = await db.run(
          `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
           VALUES (?, 'sale', ?, ?, ?, 'Main Store', 'Customer', ?)`,
          [
            moveRef,
            targetSku.id,
            targetSku.name,
            -actualDeducted,
            `Deducted via ${strategy} (${quantity} ${unit ?? targetSku.base_unit})`,
          ]
        );
        sqliteDiff.push({
          table: 'stock_moves',
          action: 'INSERT',
          rowKey: `id=${moveRes.lastInsertRowid} (${moveRef})`,
          before: null,
          after: {
            move_type: 'sale',
            sku_id: targetSku.id,
            sku_name: targetSku.name,
            qty_delta: -actualDeducted,
            location_from: 'Main Store',
            location_to: 'Customer',
          },
        });
      }
      const remainingRow = await db.get<{ total: number }>(
        'SELECT COALESCE(SUM(qty_remaining), 0) AS total FROM inventory_batches WHERE sku_id = ? AND qty_remaining > 0',
        [targetSku.id]
      );
      const remainingAfter = roundQty(Math.max(0, Number(remainingRow?.total ?? 0)));
      const lineTotal = roundMoney(actualDeducted * targetSku.selling_price);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Deducted ${actualDeducted} ${targetSku.base_unit} of ${targetSku.name} via ${strategy}${remaining > 0 ? ` (short by ${remaining})` : ''}`,
              sqliteDiff,
              data: {
                sku_id: targetSku.id,
                sku_name: targetSku.name,
                raw_qty: quantity,
                raw_unit: unit ?? targetSku.base_unit,
                converted_qty: qtyNeeded,
                actual_deducted: actualDeducted,
                shortfall: remaining,
                available_before: available,
                remaining_after: remainingAfter,
                base_unit: targetSku.base_unit,
                unit_price: targetSku.selling_price,
                line_total: lineTotal,
                strategy,
                unit_conversion: unitConv,
                batch_deductions: deductions,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'add_stock_batch',
    'Add a dated stock batch to an existing retail SKU and log a stock receipt movement.',
    {
      sku_id: z.number().int().optional(),
      sku_query: z.string().optional(),
      qty: z.number().positive(),
      unit_cost: z.number().nonnegative().optional(),
      expiry_date: z.string().optional(),
      notes: z.string().optional(),
    },
    async ({ sku_id, sku_query, qty, unit_cost, expiry_date, notes }) => {
      await db.ensureSeeded();
      const all = await fetchEnrichedInventory(db);
      let targetSku: SkuRecord | undefined;

      if (sku_id !== undefined && sku_id > 0) {
        targetSku = all.find((s) => s.id === sku_id);
      } else if (sku_query) {
        const ranked = all
          .map((sku) => ({ sku, score: scoreSkuMatch(sku_query, sku) }))
          .sort((a, b) => b.score - a.score);
        if (ranked[0] && ranked[0].score >= 35) {
          targetSku = ranked[0].sku;
        }
      }

      if (!targetSku) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: `SKU not found for ${sku_id ?? sku_query ?? 'unknown'}`,
                sqliteDiff: [],
              }),
            },
          ],
        };
      }

      const qtyRounded = roundQty(qty);
      const costPrice =
        unit_cost !== undefined && Number.isFinite(Number(unit_cost))
          ? roundMoney(unit_cost)
          : targetSku.cost_price;
      const shelfLife =
        Number(targetSku.default_shelf_life_days) ||
        CATEGORY_SHELF_LIFE_DEFAULTS[targetSku.category] ||
        180;
      const expiryDate = expiry_date && expiry_date.trim() ? expiry_date.trim() : addDaysIso(shelfLife);
      const batchCode = `${targetSku.sku_code.split('-')[0]}-ADD-${Math.floor(100 + Math.random() * 900)}`;
      const cleanNotes = notes?.trim() || 'Manual stock batch addition';

      const batchRes = await db.run(
        `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`,
        [targetSku.id, batchCode, qtyRounded, qtyRounded, costPrice, expiryDate, cleanNotes]
      );

      const moveRef = `WH/IN/${batchRes.lastInsertRowid}`;
      const moveRes = await db.run(
        `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
         VALUES (?, 'receipt', ?, ?, ?, 'Supplier', 'Main Store', ?)`,
        [moveRef, targetSku.id, targetSku.name, qtyRounded, cleanNotes]
      );

      const batch = {
        id: batchRes.lastInsertRowid,
        sku_id: targetSku.id,
        batch_code: batchCode,
        qty_remaining: qtyRounded,
        qty_initial: qtyRounded,
        cost_price: costPrice,
        expiry_date: expiryDate,
        source: 'manual',
        notes: cleanNotes,
      };
      const newTotalStock = roundQty(targetSku.total_stock + qtyRounded);

      const sqliteDiff: SqliteDiffEntry[] = [
        {
          table: 'inventory_batches',
          action: 'INSERT',
          rowKey: `id=${batch.id} (${batchCode})`,
          before: null,
          after: batch,
        },
        {
          table: 'stock_moves',
          action: 'INSERT',
          rowKey: `id=${moveRes.lastInsertRowid} (${moveRef})`,
          before: null,
          after: {
            move_type: 'receipt',
            sku_id: targetSku.id,
            qty_delta: qtyRounded,
            location_from: 'Supplier',
            location_to: 'Main Store',
          },
        },
      ];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Added ${qtyRounded} ${targetSku.base_unit} to ${targetSku.name} (batch ${batchCode}, exp ${expiryDate}, total ${newTotalStock})`,
              sqliteDiff,
              data: {
                sku_id: targetSku.id,
                sku_name: targetSku.name,
                batch,
                new_total_stock: newTotalStock,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'create_sku',
    'Create a new retail SKU with automatic India GST 2.0 rate & HSN resolution and optional opening stock batch.',
    {
      name: z.string().min(1),
      category: z.string().optional(),
      base_unit: z.string().optional(),
      selling_price: z.number().positive(),
      cost_price: z.number().nonnegative().optional(),
      opening_qty: z.number().nonnegative().optional(),
      expiry_date: z.string().optional(),
      reorder_point: z.number().nonnegative().optional(),
      supplier_id: z.number().int().optional(),
    },
    async ({
      name,
      category,
      base_unit,
      selling_price,
      cost_price,
      opening_qty,
      expiry_date,
      reorder_point,
      supplier_id,
    }) => {
      await db.ensureSeeded();
      const cleanName = name.trim();
      const all = await fetchEnrichedInventory(db);
      const existing = all.find((s) => s.name.toLowerCase() === cleanName.toLowerCase());
      if (existing) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                summary: `SKU ${existing.name} already exists (#${existing.id})`,
                sqliteDiff: [],
                data: { sku: existing, already_existed: true },
              }),
            },
          ],
        };
      }

      const sqliteDiff: SqliteDiffEntry[] = [];
      const created = await createSkuInDb(db, {
        name: cleanName,
        category,
        base_unit,
        selling_price,
        cost_price,
        reorder_point,
        supplier_id,
      });
      sqliteDiff.push(created.diff);

      const qty = roundQty(Number(opening_qty ?? 0));
      if (qty > 0) {
        const shelfLife =
          Number(created.sku.default_shelf_life_days) ||
          CATEGORY_SHELF_LIFE_DEFAULTS[created.sku.category] ||
          180;
        const exp = expiry_date && expiry_date.trim() ? expiry_date.trim() : addDaysIso(shelfLife);
        const batchCode = `${created.sku.sku_code.split('-')[0]}-OPEN-${Math.floor(100 + Math.random() * 900)}`;
        const batchRes = await db.run(
          `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'manual', 'Opening stock')`,
          [created.sku.id, batchCode, qty, qty, created.sku.cost_price, exp]
        );
        sqliteDiff.push({
          table: 'inventory_batches',
          action: 'INSERT',
          rowKey: `id=${batchRes.lastInsertRowid} (${batchCode})`,
          before: null,
          after: {
            sku_id: created.sku.id,
            batch_code: batchCode,
            qty_remaining: qty,
            expiry_date: exp,
          },
        });

        const moveRef = `WH/IN/${created.sku.id}`;
        const moveRes = await db.run(
          `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
           VALUES (?, 'receipt', ?, ?, ?, 'Opening Balance', 'Main Store', 'New SKU opening stock')`,
          [moveRef, created.sku.id, created.sku.name, qty]
        );
        sqliteDiff.push({
          table: 'stock_moves',
          action: 'INSERT',
          rowKey: `id=${moveRes.lastInsertRowid} (${moveRef})`,
          before: null,
          after: {
            move_type: 'receipt',
            sku_id: created.sku.id,
            qty_delta: qty,
            location_from: 'Opening Balance',
            location_to: 'Main Store',
          },
        });
      }

      const enriched = (await fetchEnrichedInventory(db)).find((s) => s.id === created.sku.id);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Created SKU ${created.sku.name} (₹${created.sku.selling_price}, GST ${created.sku.gst_rate ?? 5}%${qty > 0 ? `, opening stock ${qty}` : ''})`,
              sqliteDiff,
              data: {
                sku: enriched ?? created.sku,
                already_existed: false,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'ingest_supplier_bill_batches',
    'Ingest parsed supplier wholesale bill line items into dated inventory_batches using explicit expiry dates or category shelf-life rules. Can also auto-create missing SKUs.',
    {
      supplier_id: z.number().int(),
      invoice_no: z.string(),
      items: z.array(
        z.object({
          sku_id: z.number().int().optional(),
          create_if_missing: z.boolean().optional(),
          sku_name: z.string().optional(),
          category: z.string().optional(),
          base_unit: z.string().optional(),
          selling_price: z.number().positive().optional(),
          qty: z.number().positive(),
          unit_cost: z.number().nonnegative(),
          expiry_date: z.string().optional(),
          notes: z.string().optional(),
        })
      ),
    },
    async ({ supplier_id, invoice_no, items }) => {
      await db.ensureSeeded();
      const resolvedSupplierId =
        items.length > 0 ? await resolveValidSupplierId(db, supplier_id) : supplier_id;
      const sqliteDiff: SqliteDiffEntry[] = [];
      const insertedBatches: Array<Record<string, unknown>> = [];
      let totalCost = 0;

      for (const item of items) {
        let sku: RawSkuRow | null = null;
        if (item.sku_id && item.sku_id > 0) {
          sku = await db.get<RawSkuRow>('SELECT * FROM skus WHERE id = ?', [item.sku_id]);
        }
        if (!sku && (item.create_if_missing || !item.sku_id || item.sku_id === 0) && item.sku_name?.trim()) {
          const cleanSkuName = item.sku_name.trim();
          sku = await db.get<RawSkuRow>(
            'SELECT * FROM skus WHERE LOWER(name) = LOWER(?) LIMIT 1',
            [cleanSkuName]
          );
          if (!sku) {
            const derivedPrice =
              item.selling_price && item.selling_price > 0
                ? item.selling_price
                : item.unit_cost > 0
                  ? roundMoney(item.unit_cost * 1.2)
                  : 50;
            const created = await createSkuInDb(db, {
              name: cleanSkuName,
              category: item.category || 'Staples',
              base_unit: item.base_unit || 'pack',
              selling_price: derivedPrice,
              cost_price: item.unit_cost,
              supplier_id: resolvedSupplierId,
            });
            sku = created.sku;
            sqliteDiff.push(created.diff);
          }
        }
        if (!sku) continue;

        const shelfLife =
          Number(sku.default_shelf_life_days) ||
          CATEGORY_SHELF_LIFE_DEFAULTS[sku.category] ||
          180;
        const expiryDate = item.expiry_date || addDaysIso(shelfLife);
        const batchCode = `${sku.sku_code.split('-')[0]}-${invoice_no.replace(/[^A-Z0-9]/gi, '').slice(-5)}-${Math.floor(100 + Math.random() * 900)}`;
        const cleanQty = roundQty(item.qty);
        const cleanCost = roundMoney(item.unit_cost);
        const batchNote = item.notes ?? `Supplier invoice ${invoice_no} (supplier #${resolvedSupplierId})`;

        const res = await db.run(
          `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'supplier_bill', ?)`,
          [sku.id, batchCode, cleanQty, cleanQty, cleanCost, expiryDate, batchNote]
        );

        const moveRes = await db.run(
          `INSERT INTO stock_moves (reference, move_type, sku_id, sku_name, qty_delta, location_from, location_to, reason)
           VALUES (?, 'receipt', ?, ?, ?, 'Supplier', 'Main Store', ?)`,
          [invoice_no, sku.id, sku.name, cleanQty, batchNote]
        );

        const rowObj = {
          id: res.lastInsertRowid,
          sku_id: sku.id,
          sku_name: sku.name,
          batch_code: batchCode,
          qty_remaining: cleanQty,
          cost_price: cleanCost,
          expiry_date: expiryDate,
          source: 'supplier_bill',
        };
        insertedBatches.push(rowObj);
        totalCost = roundMoney(totalCost + cleanQty * cleanCost);

        sqliteDiff.push({
          table: 'inventory_batches',
          action: 'INSERT',
          rowKey: `id=${res.lastInsertRowid} (${batchCode})`,
          before: null,
          after: rowObj,
        });
        sqliteDiff.push({
          table: 'stock_moves',
          action: 'INSERT',
          rowKey: `id=${moveRes.lastInsertRowid} (${invoice_no})`,
          before: null,
          after: {
            move_type: 'receipt',
            sku_id: sku.id,
            sku_name: sku.name,
            qty_delta: cleanQty,
            location_from: 'Supplier',
            location_to: 'Main Store',
          },
        });
      }

      const txRes = await db.run(
        `INSERT INTO transactions (tx_type, customer_id, total_amount, transcript, summary, items_json, confidence_flags_json, undone)
         VALUES ('bill_ingest', NULL, ?, ?, ?, ?, '[]', 0)`,
        [
          totalCost,
          `Supplier Bill OCR: ${invoice_no}`,
          `Ingested ${insertedBatches.length} batch(es) from invoice ${invoice_no} (₹${totalCost})`,
          JSON.stringify(insertedBatches),
        ]
      );

      sqliteDiff.push({
        table: 'transactions',
        action: 'INSERT',
        rowKey: `id=${txRes.lastInsertRowid}`,
        before: null,
        after: { tx_type: 'bill_ingest', invoice_no, total_amount: totalCost },
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Ingested ${insertedBatches.length} new dated batches from invoice ${invoice_no} (₹${totalCost})`,
              sqliteDiff,
              data: {
                invoice_no,
                supplier_id: resolvedSupplierId,
                batches: insertedBatches,
                batches_created: insertedBatches,
                total_cost: totalCost,
                transaction_id: txRes.lastInsertRowid,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_morning_briefing_data',
    'Compute Daily Store Briefing intelligence: batches expiring tomorrow/today, low-stock SKUs below reorder point, and 30-day dead stock.',
    {},
    async () => {
      await db.ensureSeeded();
      const all = await fetchEnrichedInventory(db);

      const expiringTomorrow = all.flatMap((sku) =>
        sku.batches
          .filter((b) => b.qty_remaining > 0 && (b.days_to_expiry ?? 99) <= 1)
          .map((b) => ({
            sku_id: sku.id,
            sku_name: sku.name,
            batch_code: b.batch_code,
            qty_remaining: b.qty_remaining,
            base_unit: sku.base_unit,
            expiry_date: b.expiry_date,
            value_at_risk: roundMoney(b.qty_remaining * sku.selling_price),
          }))
      );

      const lowStock = all
        .filter((s) => s.is_low_stock)
        .map((s) => ({
          sku_id: s.id,
          sku_name: s.name,
          total_stock: s.total_stock,
          reorder_point: s.reorder_point,
          base_unit: s.base_unit,
          supplier_name: s.supplier_name ?? 'Primary Distributor',
        }));

      const deadStock = all
        .filter((s) => s.is_dead_stock)
        .map((s) => ({
          sku_id: s.id,
          sku_name: s.name,
          total_stock: s.total_stock,
          base_unit: s.base_unit,
          days_since_last_sale: daysSinceTimestamp(s.last_sold_at),
          tied_up_capital: roundMoney(s.total_stock * s.cost_price),
        }));

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Morning Briefing: ${expiringTomorrow.length} expiring tomorrow, ${lowStock.length} low stock, ${deadStock.length} dead stock SKUs`,
              sqliteDiff: [],
              data: {
                expiring_tomorrow: expiringTomorrow,
                low_stock: lowStock,
                dead_stock: deadStock,
              },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'list_fridges',
    'Fridge Watch: list chillers, freezers, and deep freezers with temperature, door state, and alerts.',
    {},
    async () => {
      await db.ensureSeeded();
      const rows = await db.all<Record<string, unknown>>('SELECT * FROM fridges ORDER BY id');
      const fridges = rows.map((row) => ({
        id: Number(row.id),
        name: String(row.name),
        location: String(row.location),
        kind: String(row.kind || 'chiller'),
        temperature_c: Number(row.temperature_c),
        door_open: Number(row.door_open) === 1,
        target_min: Number(row.target_min),
        target_max: Number(row.target_max),
      }));
      const open = fridges.filter((unit) => unit.door_open).length;
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Fridge Watch: ${fridges.length} units, ${open} door(s) open`,
              sqliteDiff: [],
              data: { fridges },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'register_cold_unit',
    'Fridge Watch: pair a new freezer or deep freezer (demo Wi-Fi registration) so it can be tracked.',
    {
      name: z.string().min(1),
      kind: z.enum(['freezer', 'deep_freezer', 'chiller']),
      location: z.string().optional(),
    },
    async ({ name, kind, location }) => {
      await db.ensureSeeded();
      const preset =
        kind === 'deep_freezer'
          ? { min: -28, max: -18, temp: -23 }
          : kind === 'freezer'
            ? { min: -20, max: -12, temp: -16 }
            : { min: 2, max: 6, temp: 4 };
      const res = await db.run(
        `INSERT INTO fridges (name, location, target_min, target_max, temperature_c, door_open, kind)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
        [name.trim(), (location || 'Back store').trim(), preset.min, preset.max, preset.temp, kind]
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Paired ${kind.replace('_', ' ')} "${name.trim()}"`,
              sqliteDiff: [
                {
                  table: 'fridges',
                  action: 'INSERT',
                  rowKey: `id=${res.lastInsertRowid}`,
                  before: null,
                  after: { name: name.trim(), kind },
                },
              ],
              data: { id: res.lastInsertRowid, name: name.trim(), kind },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'set_fridge_door',
    'Fridge Watch: mark a fridge, freezer, or deep freezer door open or closed.',
    {
      fridge_id: z.number().int().positive(),
      open: z.boolean(),
    },
    async ({ fridge_id, open }) => {
      await db.ensureSeeded();
      const existing = await db.get<{ id: number; name: string; door_open: number }>(
        'SELECT id, name, door_open FROM fridges WHERE id = ?',
        [fridge_id]
      );
      if (!existing) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: 'Fridge not found', summary: 'Fridge not found' }) }],
        };
      }
      await db.run(`UPDATE fridges SET door_open = ?, updated_at = datetime('now') WHERE id = ?`, [
        open ? 1 : 0,
        fridge_id,
      ]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `${existing.name} door ${open ? 'opened' : 'closed'}`,
              sqliteDiff: [
                {
                  table: 'fridges',
                  action: 'UPDATE',
                  rowKey: `id=${fridge_id}`,
                  before: { door_open: Number(existing.door_open) === 1 },
                  after: { door_open: open },
                },
              ],
              data: { id: fridge_id, door_open: open },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'assign_product_fridge',
    'Fridge Watch: store a cold-chain product (dairy, beverages, aerated drinks, milk, paneer, frozen snacks) in a specific fridge.',
    {
      sku_id: z.number().int().positive(),
      fridge_id: z.number().int().positive().nullable(),
    },
    async ({ sku_id, fridge_id }) => {
      await db.ensureSeeded();
      const sku = await db.get<{ id: number; name: string; category: string }>(
        'SELECT id, name, category FROM skus WHERE id = ?',
        [sku_id]
      );
      if (!sku) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: 'Product not found', summary: 'Product not found' }) }],
        };
      }
      if (!isColdChainProduct(sku.category, sku.name)) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: 'Only cold-chain products can be assigned to a fridge',
                summary: `${sku.name} is not a cold-chain product`,
              }),
            },
          ],
        };
      }
      await db.run('UPDATE skus SET fridge_id = ? WHERE id = ?', [fridge_id, sku_id]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: fridge_id ? `Stored ${sku.name} in fridge #${fridge_id}` : `Cleared fridge for ${sku.name}`,
              sqliteDiff: [
                {
                  table: 'skus',
                  action: 'UPDATE',
                  rowKey: `id=${sku_id}`,
                  before: null,
                  after: { fridge_id },
                },
              ],
              data: { sku_id, fridge_id },
            }),
          },
        ],
      };
    }
  );

  return server;
}

export async function handleInventoryMcpRequest(request: Request, db: DbAdapter): Promise<Response> {
  const server = createInventoryMcpServer(db);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
