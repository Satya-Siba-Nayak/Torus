import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import type { DbAdapter } from '@torus/db';
import {
  addDaysIso,
  CATEGORY_SHELF_LIFE_DEFAULTS,
  normalizeIndianUnit,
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

export function createInventoryMcpServer(db: DbAdapter): McpServer {
  const server = new McpServer({
    name: 'inventory_mcp',
    version: '1.0.0',
  });

  server.tool(
    'list_inventory',
    'List all Kirana SKUs with FEFO-ordered batches, stock levels, expiry alerts, low-stock flags, and dead-stock flags.',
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

      const batches = await db.all<RawBatchRow>(
        `SELECT * FROM inventory_batches WHERE sku_id = ? AND qty_remaining > 0 ${orderClause}`,
        [targetSku.id]
      );

      const available = roundQty(batches.reduce((sum, b) => sum + Number(b.qty_remaining), 0));
      let remaining = qtyNeeded;
      const deductions: BatchDeduction[] = [];
      const sqliteDiff: SqliteDiffEntry[] = [];
      const strategy: 'FEFO' | 'NEWEST_OVERRIDE' = prefer_newest_batch ? 'NEWEST_OVERRIDE' : 'FEFO';

      for (const batch of batches) {
        if (remaining <= 0) break;
        const batchAvail = roundQty(Number(batch.qty_remaining));
        const take = roundQty(Math.min(batchAvail, remaining));
        const nextRemaining = roundQty(batchAvail - take);

        await db.run('UPDATE inventory_batches SET qty_remaining = ? WHERE id = ?', [
          nextRemaining,
          batch.id,
        ]);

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
                remaining_after: roundQty(Math.max(0, available - actualDeducted)),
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
    'ingest_supplier_bill_batches',
    'Ingest parsed supplier wholesale bill line items into dated inventory_batches using explicit expiry dates or category shelf-life rules.',
    {
      supplier_id: z.number().int(),
      invoice_no: z.string(),
      items: z.array(
        z.object({
          sku_id: z.number().int(),
          qty: z.number().positive(),
          unit_cost: z.number().nonnegative(),
          expiry_date: z.string().optional(),
          notes: z.string().optional(),
        })
      ),
    },
    async ({ supplier_id, invoice_no, items }) => {
      await db.ensureSeeded();
      const sqliteDiff: SqliteDiffEntry[] = [];
      const insertedBatches: Array<Record<string, unknown>> = [];
      let totalCost = 0;

      for (const item of items) {
        const sku = await db.get<RawSkuRow>('SELECT * FROM skus WHERE id = ?', [item.sku_id]);
        if (!sku) continue;
        const shelfLife =
          Number(sku.default_shelf_life_days) ||
          CATEGORY_SHELF_LIFE_DEFAULTS[sku.category] ||
          180;
        const expiryDate = item.expiry_date || addDaysIso(shelfLife);
        const batchCode = `${sku.sku_code.split('-')[0]}-${invoice_no.replace(/[^A-Z0-9]/gi, '').slice(-5)}-${Math.floor(100 + Math.random() * 900)}`;

        const res = await db.run(
          `INSERT INTO inventory_batches (sku_id, batch_code, qty_remaining, qty_initial, cost_price, expiry_date, source, notes)
           VALUES (?, ?, ?, ?, ?, ?, 'supplier_bill', ?)`,
          [
            sku.id,
            batchCode,
            roundQty(item.qty),
            roundQty(item.qty),
            roundMoney(item.unit_cost),
            expiryDate,
            item.notes ?? `Supplier invoice ${invoice_no} (supplier #${supplier_id})`,
          ]
        );

        const rowObj = {
          id: res.lastInsertRowid,
          sku_id: sku.id,
          sku_name: sku.name,
          batch_code: batchCode,
          qty_remaining: roundQty(item.qty),
          cost_price: roundMoney(item.unit_cost),
          expiry_date: expiryDate,
          source: 'supplier_bill',
        };
        insertedBatches.push(rowObj);
        totalCost = roundMoney(totalCost + item.qty * item.unit_cost);

        sqliteDiff.push({
          table: 'inventory_batches',
          action: 'INSERT',
          rowKey: `id=${res.lastInsertRowid} (${batchCode})`,
          before: null,
          after: rowObj,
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
                supplier_id,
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
    'Compute Morning Galla Briefing intelligence: batches expiring tomorrow/today, low-stock SKUs below reorder point, and 30-day dead stock.',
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
