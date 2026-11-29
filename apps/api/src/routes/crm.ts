import { Hono } from 'hono';
import { archiveInactiveZeroDebtCustomers } from '@torus/db';
import {
  addDaysIso,
  parsePhoneParts,
  roundMoney,
  validateStructuredPhone,
  type CrmDeal,
  type KhataCustomer,
} from '@torus/shared';
import type { AppBindings, AppRouteContext } from './context.js';

const DEAL_PROBABILITY_BY_STAGE: Record<CrmDeal['stage'], number> = {
  new: 25,
  qualified: 50,
  proposal: 75,
  won: 100,
};

export function createCrmRoutes(ctx: AppRouteContext) {
  const router = new Hono<{ Bindings: AppBindings }>();

  router.post('/api/crm/payment', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `crm_pay_${Date.now()}`;

    const body = (await c.req.json().catch(() => ({}))) as {
      customer_name?: string;
      amount?: number;
      payment_method?: 'Cash' | 'UPI' | 'Card' | 'Bank Transfer';
      note?: string;
    };
    const customerName = String(body.customer_name || '').trim();
    const amount = Number(body.amount || 0);
    if (!customerName || amount <= 0) {
      return c.json({ error: 'Valid customer_name and positive amount required.' }, 400);
    }
    const validPaymentMethods = new Set(['Cash', 'UPI', 'Card', 'Bank Transfer']);
    const paymentMethod =
      body.payment_method && validPaymentMethods.has(body.payment_method)
        ? body.payment_method
        : undefined;

    const res = await mcp.callTool(
      'billing_khata_mcp',
      'record_khata_payment',
      {
        customer_query: customerName,
        amount,
        ...(paymentMethod ? { payment_method: paymentMethod } : {}),
        transcript: body.note || `CRM Payment: ₹${amount} received from ${customerName}`,
      },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, data: res.data, summary: res.summary, trace: res.trace });
  });

  router.post('/api/crm/customers', async (c) => {
    const db = await ctx.getDb(c);
    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `crm_add_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string;
      phone_country_code?: string;
      phone_number?: string;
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

    const hasPhoneInput = Boolean(
      String(body.phone || '').trim() || String(body.phone_number || '').trim()
    );
    let normalizedPhone: { phone: string; countryCode: string; localNumber: string } | null = null;
    if (hasPhoneInput) {
      const parsed = parsePhoneParts(body.phone, body.phone_country_code, body.phone_number);
      const code = body.phone_country_code !== undefined ? body.phone_country_code : parsed.countryCode;
      const local = body.phone_number !== undefined ? body.phone_number : parsed.localNumber;
      const check = validateStructuredPhone(code, local, { required: false });
      if (!check.ok) {
        return c.json({ error: check.error }, 400);
      }
      normalizedPhone = {
        phone: check.phone,
        countryCode: check.countryCode,
        localNumber: check.localNumber,
      };
    }

    const res = await mcp.callTool<{ customer: KhataCustomer; already_existed: boolean }>(
      'billing_khata_mcp',
      'create_customer',
      {
        name,
        ...(normalizedPhone
          ? {
              phone: normalizedPhone.phone,
              phone_country_code: normalizedPhone.countryCode,
              phone_number: normalizedPhone.localNumber,
            }
          : {}),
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

  router.patch('/api/crm/customers/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id) return c.json({ error: 'Invalid customer id' }, 400);

    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `crm_upd_${Date.now()}`;
    const body = (await c.req.json().catch(() => ({}))) as {
      name?: string;
      phone?: string;
      phone_country_code?: string;
      phone_number?: string;
      email?: string;
      address?: string;
      gstin?: string;
      credit_limit?: number;
      archived?: boolean;
    };

    if (body.archived === true) {
      const existing = await db.get<{ name: string; khata_balance: number }>(
        'SELECT name, khata_balance FROM khata_customers WHERE id = ?',
        [id]
      );
      if (existing && Number(existing.khata_balance || 0) > 0) {
        return c.json(
          { error: `Cannot archive ${existing.name} while ₹${existing.khata_balance} debt remains.` },
          400
        );
      }
    }

    let phonePatch: { phone: string; phone_country_code: string; phone_number: string } | null = null;
    if (
      body.phone !== undefined ||
      body.phone_country_code !== undefined ||
      body.phone_number !== undefined
    ) {
      const parsed = parsePhoneParts(body.phone, body.phone_country_code, body.phone_number);
      const code = body.phone_country_code !== undefined ? body.phone_country_code : parsed.countryCode;
      const local = body.phone_number !== undefined ? body.phone_number : parsed.localNumber;
      const check = validateStructuredPhone(code, local, { required: false });
      if (!check.ok) {
        return c.json({ error: check.error }, 400);
      }
      phonePatch = {
        phone: check.phone,
        phone_country_code: check.countryCode,
        phone_number: check.localNumber,
      };
    }

    const res = await mcp.callTool<{ customer: KhataCustomer }>(
      'billing_khata_mcp',
      'update_customer',
      {
        customer_id: id,
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(phonePatch ?? {}),
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.gstin !== undefined ? { gstin: body.gstin } : {}),
        ...(body.credit_limit !== undefined ? { credit_limit: Number(body.credit_limit) } : {}),
        ...(body.archived !== undefined ? { archived: Boolean(body.archived) } : {}),
      },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, customer: res.data.customer, summary: res.summary, trace: res.trace });
  });

  router.post('/api/crm/customers/archive-inactive', async (c) => {
    const db = await ctx.getDb(c);
    await db.ensureSeeded();
    const result = await archiveInactiveZeroDebtCustomers(db);
    return c.json({
      ok: true,
      archivedCount: result.archivedCount,
      archivedIds: result.archivedIds,
      summary:
        result.archivedCount > 0
          ? `Archived ${result.archivedCount} inactive customer(s) (>3 months with ₹0 balance).`
          : 'No inactive zero-balance customers (>3 months) required archiving.',
    });
  });

  router.delete('/api/crm/customers/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    if (!id) return c.json({ error: 'Invalid customer id' }, 400);

    const aiStatus = ctx.getAiStatus(c);
    const mcp = ctx.getMcp(db);
    const traceId = `crm_del_${Date.now()}`;
    const res = await mcp.callTool<{ deleted: boolean; customer_id: number; name: string }>(
      'billing_khata_mcp',
      'delete_customer',
      { customer_id: id },
      { traceId, mode: aiStatus.mode }
    );
    return c.json({ ok: true, ...res.data, summary: res.summary, trace: res.trace });
  });

  router.post('/api/crm/deals', async (c) => {
    const db = await ctx.getDb(c);
    const body = (await c.req.json().catch(() => ({}))) as Partial<CrmDeal>;
    const title = String(body.title || '').trim();
    const customerName = String(body.customer_name || 'Walk-in Lead').trim();
    if (!title) return c.json({ error: 'Deal title is required.' }, 400);

    const stage = body.stage || 'new';
    const res = await db.run(
      `INSERT INTO crm_deals (title, customer_id, customer_name, stage, expected_revenue, probability, priority, expected_close_date, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        title,
        body.customer_id ?? null,
        customerName,
        stage,
        roundMoney(Number(body.expected_revenue || 0)),
        Number(body.probability ?? DEAL_PROBABILITY_BY_STAGE[stage] ?? 25),
        body.priority || 'medium',
        body.expected_close_date || addDaysIso(7),
        body.notes || null,
      ]
    );
    return c.json({ ok: true, id: res.lastInsertRowid });
  });

  router.patch('/api/crm/deals/:id', async (c) => {
    const db = await ctx.getDb(c);
    const id = Number(c.req.param('id'));
    const body = (await c.req.json().catch(() => ({}))) as { stage?: CrmDeal['stage'] };
    const stage = body.stage;
    if (!stage || !['new', 'qualified', 'proposal', 'won'].includes(stage)) {
      return c.json({ error: 'Invalid stage' }, 400);
    }
    await db.run('UPDATE crm_deals SET stage = ?, probability = ? WHERE id = ?', [
      stage,
      DEAL_PROBABILITY_BY_STAGE[stage],
      id,
    ]);
    return c.json({ ok: true, id, stage });
  });

  return router;
}
