import { Hono } from 'hono';
import { isValidEmailAddress, type RestockOrderGroup, type Supplier } from '@torus/shared';
import type { AppBindings, AppRouteContext } from './context.js';

export function createSupplierRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.get('/api/suppliers', async (c) => {
    const db = await ctx.getDb(c);
    const suppliers = await db.all<Supplier>('SELECT * FROM suppliers ORDER BY id ASC');
    return c.json({ ok: true, suppliers });
  });

  router.post('/api/suppliers', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `sup_add_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      contact_name?: string;
      whatsapp_phone?: string;
      email?: string;
      category?: string;
      lead_time_days?: number;
    };
    const name = String(body.name || '').trim();
    if (!name) {
      return c.json({ error: 'Supplier name is required.' }, 400);
    }
    const email = String(body.email || '').trim();
    if (email && !isValidEmailAddress(email)) {
      return c.json({ error: 'Enter a valid supplier email address.' }, 400);
    }

    const res = await mcp.callTool<{ supplier: Supplier; already_existed: boolean }>(
      'restock_mcp',
      'create_supplier',
      {
        name,
        ...(body.contact_name !== undefined ? { contact_name: String(body.contact_name).trim() } : {}),
        ...(body.whatsapp_phone !== undefined
          ? { whatsapp_phone: String(body.whatsapp_phone).trim() }
          : {}),
        ...(body.email !== undefined ? { email } : {}),
        ...(body.category !== undefined ? { category: String(body.category).trim() } : {}),
        ...(body.lead_time_days !== undefined
          ? { lead_time_days: Math.max(1, Math.round(Number(body.lead_time_days))) }
          : {}),
      },
      { traceId, mode: aiStatus.mode }
    );

    return c.json({
      ok: true,
      supplier: res.data.supplier,
      already_existed: Boolean(res.data.already_existed),
      summary: res.summary,
      trace: res.trace,
    });
  });

  router.patch('/api/suppliers/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id || id <= 0) return c.json({ error: 'Invalid supplier id.' }, 400);

    const existing = await db.get<Supplier>('SELECT * FROM suppliers WHERE id = ?', [id]);
    if (!existing) return c.json({ error: 'Supplier not found.' }, 404);

    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      contact_name?: string;
      whatsapp_phone?: string;
      email?: string;
      category?: string;
      lead_time_days?: number;
    };

    const nextName =
      body.name !== undefined ? String(body.name).trim() : existing.name;
    if (!nextName) return c.json({ error: 'Supplier name cannot be empty.' }, 400);

    const nextEmail =
      body.email !== undefined ? String(body.email).trim() : String(existing.email || '');
    if (nextEmail && !isValidEmailAddress(nextEmail)) {
      return c.json({ error: 'Enter a valid supplier email address.' }, 400);
    }

    const nextContact =
      body.contact_name !== undefined ? String(body.contact_name).trim() : existing.contact_name;
    const nextPhone =
      body.whatsapp_phone !== undefined
        ? String(body.whatsapp_phone).trim()
        : existing.whatsapp_phone;
    const nextCategory =
      body.category !== undefined ? String(body.category).trim() : existing.category;
    const nextLead =
      body.lead_time_days !== undefined && Number.isFinite(Number(body.lead_time_days))
        ? Math.max(1, Math.round(Number(body.lead_time_days)))
        : Number(existing.lead_time_days);

    await db.run(
      `UPDATE suppliers
       SET name = ?, contact_name = ?, whatsapp_phone = ?, email = ?, category = ?, lead_time_days = ?
       WHERE id = ?`,
      [nextName, nextContact, nextPhone, nextEmail, nextCategory, nextLead, id]
    );

    const updated = await db.get<Supplier>('SELECT * FROM suppliers WHERE id = ?', [id]);
    return c.json({
      ok: true,
      supplier: updated,
      summary: `Updated supplier ${nextName}`,
    });
  });

  router.post('/api/restock/manual', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `restock_manual_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      supplier_id?: number;
      items?: Array<{ sku_id: number; order_qty: number }>;
      notes?: string;
      shop_name?: string;
    };

    const supplierId = Number(body.supplier_id);
    const items = Array.isArray(body.items)
      ? body.items
          .map((item) => ({
            sku_id: Number(item?.sku_id),
            order_qty: Number(item?.order_qty),
          }))
          .filter((item) => item.sku_id > 0 && Number.isFinite(item.order_qty) && item.order_qty > 0)
      : [];

    if (!supplierId || supplierId <= 0) {
      return c.json({ error: 'Select a valid supplier.' }, 400);
    }
    if (items.length === 0) {
      return c.json({ error: 'Add at least one product with a positive quantity.' }, 400);
    }

    const res = await mcp.callTool<{ group: RestockOrderGroup }>(
      'restock_mcp',
      'create_manual_restock_order',
      {
        supplier_id: supplierId,
        items,
        ...(body.notes !== undefined ? { notes: String(body.notes).trim() } : {}),
        ...(body.shop_name !== undefined ? { shop_name: String(body.shop_name).trim() } : {}),
      },
      { traceId, mode: aiStatus.mode }
    );

    return c.json({
      ok: true,
      group: res.data.group,
      summary: res.summary,
      trace: res.trace,
    });
  });

  router.delete('/api/suppliers/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id || id <= 0) return c.json({ error: 'Invalid supplier id.' }, 400);

    const existing = await db.get<Supplier>('SELECT * FROM suppliers WHERE id = ?', [id]);
    if (!existing) return c.json({ error: 'Supplier not found.' }, 404);

    const refRow = await db.get<{ cnt: number }>(
      'SELECT COUNT(*) as cnt FROM skus WHERE supplier_id = ?',
      [id]
    );
    const skuCount = Number(refRow?.cnt ?? 0);
    if (skuCount > 0) {
      return c.json(
        {
          error: `Cannot delete supplier "${existing.name}" because ${skuCount} SKU(s) still reference it.`,
        },
        400
      );
    }

    await db.run('DELETE FROM restock_orders WHERE supplier_id = ?', [id]);
    await db.run('DELETE FROM suppliers WHERE id = ?', [id]);

    return c.json({
      ok: true,
      deleted: true,
      id,
      name: existing.name,
      summary: `Deleted supplier ${existing.name}`,
    });
  });

  return router;
}
