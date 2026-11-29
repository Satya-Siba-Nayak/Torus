import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import type { DbAdapter } from '@torus/db';
import { roundMoney, roundQty, type RestockOrderGroup, type SqliteDiffEntry, type Supplier } from '@torus/shared';

interface LowStockRow {
  sku_id: number;
  sku_name: string;
  base_unit: string;
  cost_price: number;
  reorder_point: number;
  reorder_qty: number;
  current_stock: number;
  supplier_id: number;
  supplier_name: string;
  contact_name: string;
  whatsapp_phone: string;
}

export function createRestockMcpServer(db: DbAdapter): McpServer {
  const server = new McpServer({
    name: 'restock_mcp',
    version: '1.0.0',
  });

  server.tool(
    'list_suppliers',
    'List all retail distributors and wholesale suppliers with WhatsApp numbers and lead times.',
    {},
    async () => {
      await db.ensureSeeded();
      const suppliers = await db.all<Supplier>('SELECT * FROM suppliers ORDER BY id ASC');
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Loaded ${suppliers.length} suppliers`,
              sqliteDiff: [],
              data: { suppliers },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'create_supplier',
    'Create a new retail distributor or wholesale supplier with contact details, WhatsApp number, category, and lead time.',
    {
      name: z.string().min(1),
      contact_name: z.string().optional(),
      whatsapp_phone: z.string().optional(),
      category: z.string().optional(),
      lead_time_days: z.number().int().min(1).max(60).optional(),
    },
    async ({ name, contact_name, whatsapp_phone, category, lead_time_days }) => {
      await db.ensureSeeded();
      const cleanName = name.trim();
      const existing = await db.get<Supplier>(
        'SELECT * FROM suppliers WHERE LOWER(name) = LOWER(?) LIMIT 1',
        [cleanName]
      );
      if (existing) {
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                summary: `Supplier ${existing.name} already exists (#${existing.id})`,
                sqliteDiff: [],
                data: { supplier: existing, already_existed: true },
              }),
            },
          ],
        };
      }

      const cleanContact = (contact_name || 'Primary Contact').trim() || 'Primary Contact';
      const cleanPhone = (whatsapp_phone || '').trim();
      const cleanCategory = (category || 'General Retail').trim() || 'General Retail';
      const leadDays = Math.max(1, Math.round(Number(lead_time_days ?? 1)));

      const res = await db.run(
        `INSERT INTO suppliers (name, contact_name, whatsapp_phone, category, lead_time_days)
         VALUES (?, ?, ?, ?, ?)`,
        [cleanName, cleanContact, cleanPhone, cleanCategory, leadDays]
      );

      const created = await db.get<Supplier>('SELECT * FROM suppliers WHERE id = ?', [
        res.lastInsertRowid,
      ]);
      const supplier: Supplier = created ?? {
        id: res.lastInsertRowid,
        name: cleanName,
        contact_name: cleanContact,
        whatsapp_phone: cleanPhone,
        category: cleanCategory,
        lead_time_days: leadDays,
        created_at: new Date().toISOString().replace('T', ' ').slice(0, 19),
      };

      const sqliteDiff: SqliteDiffEntry[] = [
        {
          table: 'suppliers',
          action: 'INSERT',
          rowKey: `id=${supplier.id} (${supplier.name})`,
          before: null,
          after: {
            id: supplier.id,
            name: supplier.name,
            contact_name: supplier.contact_name,
            whatsapp_phone: supplier.whatsapp_phone,
            category: supplier.category,
            lead_time_days: supplier.lead_time_days,
          },
        },
      ];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Added supplier ${supplier.name} (#${supplier.id})`,
              sqliteDiff,
              data: { supplier, already_existed: false },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'analyze_restock_needs',
    'Find all SKUs at or below reorder_point, grouped with their assigned wholesale supplier.',
    {
      supplier_id: z.number().int().optional(),
      include_near_threshold: z.boolean().optional(),
    },
    async ({ supplier_id, include_near_threshold }) => {
      await db.ensureSeeded();
      const rows = await db.all<LowStockRow>(`
        SELECT
          s.id AS sku_id,
          s.name AS sku_name,
          s.base_unit,
          s.cost_price,
          s.reorder_point,
          s.reorder_qty,
          COALESCE(SUM(CASE WHEN b.qty_remaining > 0 THEN b.qty_remaining ELSE 0 END), 0) AS current_stock,
          sup.id AS supplier_id,
          sup.name AS supplier_name,
          sup.contact_name,
          sup.whatsapp_phone
        FROM skus s
        INNER JOIN suppliers sup ON sup.id = s.supplier_id
        LEFT JOIN inventory_batches b ON b.sku_id = s.id
        GROUP BY s.id
        ORDER BY sup.id ASC, s.id ASC
      `);

      const thresholdMult = include_near_threshold ? 1.25 : 1.0;
      const needed = rows.filter((r) => {
        if (supplier_id && r.supplier_id !== supplier_id) return false;
        return Number(r.current_stock) <= Number(r.reorder_point) * thresholdMult;
      });

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Found ${needed.length} SKU(s) needing restock`,
              sqliteDiff: [],
              data: { low_stock_items: needed },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'generate_whatsapp_restock_orders',
    'Generate supplier-grouped WhatsApp restock messages in crisp Hinglish/English retail format, persist draft restock_orders, and return wa.me links.',
    {
      supplier_id: z.number().int().optional(),
      shop_name: z.string().optional(),
    },
    async ({ supplier_id, shop_name }) => {
      await db.ensureSeeded();
      const storeLabel = shop_name || 'Torus Store';

      const rows = await db.all<LowStockRow>(`
        SELECT
          s.id AS sku_id,
          s.name AS sku_name,
          s.base_unit,
          s.cost_price,
          s.reorder_point,
          s.reorder_qty,
          COALESCE(SUM(CASE WHEN b.qty_remaining > 0 THEN b.qty_remaining ELSE 0 END), 0) AS current_stock,
          sup.id AS supplier_id,
          sup.name AS supplier_name,
          sup.contact_name,
          sup.whatsapp_phone
        FROM skus s
        INNER JOIN suppliers sup ON sup.id = s.supplier_id
        LEFT JOIN inventory_batches b ON b.sku_id = s.id
        GROUP BY s.id
        ORDER BY sup.id ASC, s.id ASC
      `);

      const lowRows = rows.filter((r) => {
        if (supplier_id && r.supplier_id !== supplier_id) return false;
        return Number(r.current_stock) <= Number(r.reorder_point);
      });

      const grouped = new Map<number, RestockOrderGroup>();
      for (const r of lowRows) {
        const orderQty = roundQty(Math.max(Number(r.reorder_qty), Number(r.reorder_point) * 2 - Number(r.current_stock)));
        const estCost = roundMoney(orderQty * Number(r.cost_price));

        let grp = grouped.get(r.supplier_id);
        if (!grp) {
          grp = {
            supplier_id: r.supplier_id,
            supplier_name: r.supplier_name,
            contact_name: r.contact_name,
            whatsapp_phone: r.whatsapp_phone,
            items: [],
            estimated_total: 0,
            whatsapp_message: '',
            whatsapp_url: '',
          };
          grouped.set(r.supplier_id, grp);
        }
        grp.items.push({
          sku_id: r.sku_id,
          sku_name: r.sku_name,
          current_stock: roundQty(Number(r.current_stock)),
          reorder_point: roundQty(Number(r.reorder_point)),
          order_qty: orderQty,
          base_unit: r.base_unit,
          estimated_cost: estCost,
        });
        grp.estimated_total = roundMoney(grp.estimated_total + estCost);
      }

      const sqliteDiff: SqliteDiffEntry[] = [];
      const groups: RestockOrderGroup[] = [];

      for (const grp of grouped.values()) {
        const lines = grp.items.map(
          (item, idx) =>
            `${idx + 1}. ${item.sku_name} — *${item.order_qty} ${item.base_unit}* (stock left: ${item.current_stock})`
        );
        const message = [
          `Namaste ${grp.contact_name} ji 🙏`,
          `*Restock Order — ${storeLabel}*`,
          ``,
          ...lines,
          ``,
          `Est. Bill: ~₹${grp.estimated_total.toLocaleString('en-IN')}`,
          `Please subah delivery bhej dijiye. Dhanyavaad!`,
        ].join('\n');

        const digits = grp.whatsapp_phone.replace(/[^0-9]/g, '');
        grp.whatsapp_message = message;
        grp.whatsapp_url = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

        const res = await db.run(
          `INSERT INTO restock_orders (supplier_id, status, items_json, whatsapp_message, estimated_total)
           VALUES (?, 'draft', ?, ?, ?)`,
          [grp.supplier_id, JSON.stringify(grp.items), message, grp.estimated_total]
        );

        sqliteDiff.push({
          table: 'restock_orders',
          action: 'INSERT',
          rowKey: `id=${res.lastInsertRowid} (${grp.supplier_name})`,
          before: null,
          after: {
            supplier: grp.supplier_name,
            item_count: grp.items.length,
            estimated_total: grp.estimated_total,
            status: 'draft',
          },
        });

        groups.push(grp);
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Generated ${groups.length} supplier-grouped WhatsApp restock order(s) covering ${lowRows.length} low-stock SKU(s)`,
              sqliteDiff,
              data: { groups },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_cctv_snapshot',
    'CCTV Floor: list cameras, shelf zones, recent vision events, and open unpaid walk-out alerts.',
    {},
    async () => {
      await db.ensureSeeded();
      const cameras = await db.all('SELECT * FROM cctv_cameras ORDER BY id');
      const zones = await db.all('SELECT * FROM cctv_zones ORDER BY id');
      const events = await db.all(
        'SELECT * FROM cctv_events ORDER BY datetime(created_at) DESC, id DESC LIMIT 12'
      );
      const alerts = await db.all(
        "SELECT * FROM cctv_alerts WHERE status = 'open' ORDER BY datetime(created_at) DESC LIMIT 12"
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `CCTV Floor: ${cameras.length} cameras, ${alerts.length} open walk-out alert(s)`,
              sqliteDiff: [],
              data: { cameras, zones, events, alerts },
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'dismiss_cctv_alert',
    'CCTV Floor: dismiss an open unpaid walk-out alert after the shopkeeper reviews it.',
    { alert_id: z.number().int().positive() },
    async ({ alert_id }) => {
      await db.ensureSeeded();
      const alert = await db.get<{ id: number; sku_name: string; status: string }>(
        'SELECT id, sku_name, status FROM cctv_alerts WHERE id = ?',
        [alert_id]
      );
      if (!alert) {
        return {
          isError: true,
          content: [{ type: 'text', text: JSON.stringify({ error: 'Alert not found', summary: 'Alert not found' }) }],
        };
      }
      await db.run(
        `UPDATE cctv_alerts SET status = 'dismissed', resolved_at = datetime('now') WHERE id = ?`,
        [alert_id]
      );
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              summary: `Dismissed walk-out alert for ${alert.sku_name}`,
              sqliteDiff: [
                {
                  table: 'cctv_alerts',
                  action: 'UPDATE',
                  rowKey: `id=${alert_id}`,
                  before: { status: alert.status },
                  after: { status: 'dismissed' },
                },
              ],
              data: { alert_id, status: 'dismissed' },
            }),
          },
        ],
      };
    }
  );

  return server;
}

export async function handleRestockMcpRequest(request: Request, db: DbAdapter): Promise<Response> {
  const server = createRestockMcpServer(db);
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
