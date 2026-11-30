import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { clearD1SchemaCache, D1Adapter } from '../packages/db/dist/d1.js';
import { loadCctvSnapshot } from '../apps/api/dist/addons/cctv.js';
import { loadFridges, loadStaff } from '../apps/api/dist/addons/shop-ops.js';
import { SqliteAdapter } from '../packages/db/dist/sqlite.js';
import { createApp } from '../apps/api/dist/app.js';
import { extractDocumentWithGeminiVision, normalizeExpiryDate } from '../apps/api/dist/ai/bill-ocr.js';
import { getRotatedKeyOrder, parseKeyPool } from '../apps/api/dist/ai/key-pool.js';
import { buildSystemPrompt } from '../apps/api/dist/ai/llm.js';

function createTestHarness() {
  const db = new SqliteAdapter(':memory:');
  const app = createApp({
    getDb: () => db,
    mcpConfig: { useInProcessWorkerDispatch: true },
  });
  return { db, app };
}

test('End-to-end KiranaOS workflows via real Streamable HTTP MCP servers', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  // 1. Verify 30 seeded SKUs across 4 GST slabs, 10 customers, 6 suppliers, 14 days of transactions, and security headers
  const dashRes = await app.request('/api/dashboard');
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(dashRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(dashRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const dash = await dashRes.json();
  assert.equal(dash.skus.length, 30);
  assert.equal(dash.customers.length, 10);
  assert.equal(dash.suppliers.length, 6);
  assert.ok(dash.transactions.length >= 28);
  assert.equal(dash.deals.length, 8);
  assert.equal(dash.salesOrders.length, 8);
  assert.equal(dash.invoices.length, 8);
  assert.ok(dash.stockMoves.length >= 10);
  assert.equal(dash.storeState, 'seeded');
  assert.equal(dash.adminPinConfigured, false);
  const gstRates = new Set(dash.skus.map((s) => s.gst_rate));
  for (const slab of [0, 5, 18, 40]) {
    assert.ok(gstRates.has(slab), `Expected GST slab ${slab}% to be seeded`);
  }
  const txDays = new Set(dash.transactions.map((t) => String(t.created_at).slice(0, 10)));
  assert.equal(txDays.size, 14);
  assert.equal(dash.ai.mode, 'zero_key_demo');
  assert.deepEqual(dash.ai.keyPoolCounts, { gemini: 0, openrouter: 0, groq: 0, sarvam: 0 });
  assert.equal(dash.ai.managedByServer, false);

  const amulBefore = dash.skus.find((s) => s.sku_code === 'MLK-AMUL-500');
  assert.equal(amulBefore.batches.length, 2);
  const amulOldBefore = amulBefore.batches.find((b) => b.batch_code === 'AMUL-OLD-01').qty_remaining;
  const amulNewBefore = amulBefore.batches.find((b) => b.batch_code === 'AMUL-NEW-02').qty_remaining;
  const sharmaBefore = dash.customers.find((c) => c.name === 'Sharma ji').khata_balance;

  // 2. Voice billing: mid-sentence self-correction ("teen nahi do") + newest-batch override ("aaj wala Amul doodh") + colloquial "darjan" + Khata
  const voiceRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transcript:
        'Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do',
    }),
  });
  assert.equal(voiceRes.status, 200);
  const voiceJson = await voiceRes.json();
  assert.equal(voiceJson.intent, 'sale');
  assert.equal(voiceJson.modelTelemetry.providerUsed, 'torus-fast');
  assert.equal(voiceJson.modelTelemetry.modelUsed, 'deterministic-parser');
  assert.equal(voiceJson.modelTelemetry.didFailover, false);
  assert.equal(voiceJson.modelTelemetry.attempts.length, 1);
  assert.equal(voiceJson.modelTelemetry.attempts[0].status, 'ok');
  assert.ok(voiceJson.confirmationCard.selfCorrectionApplied.includes('teen'));
  assert.equal(voiceJson.transaction.total_amount, 2 * 28 + 12 * 7); // ₹56 + ₹84 = ₹140
  assert.ok(
    voiceJson.confirmationCard.confidenceFlags.some((f) => f.severity === 'amber'),
    'Should include amber flags for override / self-correction'
  );
  assert.ok(voiceJson.traces.some((t) => t.server === 'inventory_mcp' && t.tool === 'deduct_stock_fefo'));
  assert.ok(voiceJson.traces.some((t) => t.server === 'billing_khata_mcp' && t.tool === 'create_bill_entry'));

  // Verify newest batch was deducted (not tomorrow-expiring batch) and Sharma ji Khata increased by ₹140
  const dashAfterSale = await (await app.request('/api/dashboard')).json();
  const amulAfter = dashAfterSale.skus.find((s) => s.sku_code === 'MLK-AMUL-500');
  assert.equal(amulAfter.batches.find((b) => b.batch_code === 'AMUL-OLD-01').qty_remaining, amulOldBefore);
  assert.equal(amulAfter.batches.find((b) => b.batch_code === 'AMUL-NEW-02').qty_remaining, amulNewBefore - 2);
  assert.equal(
    dashAfterSale.customers.find((c) => c.name === 'Sharma ji').khata_balance,
    sharmaBefore + 140
  );

  // 3. Spoken Undo ("Last entry undo kar do") restores exact batch + Khata balance
  const undoRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'Last entry undo kar do' }),
  });
  assert.equal(undoRes.status, 200);
  const undoJson = await undoRes.json();
  assert.equal(undoJson.intent, 'undo');

  const dashAfterUndo = await (await app.request('/api/dashboard')).json();
  const amulRestored = dashAfterUndo.skus.find((s) => s.sku_code === 'MLK-AMUL-500');
  assert.equal(amulRestored.batches.find((b) => b.batch_code === 'AMUL-NEW-02').qty_remaining, amulNewBefore);
  assert.equal(dashAfterUndo.customers.find((c) => c.name === 'Sharma ji').khata_balance, sharmaBefore);

  // 4. Colloquial units ("2 paav basmati chawal aur 1 patta Clinic Plus shampoo cash") + default FEFO
  const unitRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: '2 paav basmati chawal aur 1 patta Clinic Plus shampoo cash' }),
  });
  assert.equal(unitRes.status, 200);
  const unitJson = await unitRes.json();
  assert.equal(unitJson.intent, 'sale');
  // 2 paav = 0.5 kg * 120 = 60; 1 patta Clinic Plus = 16 sachets * 2 = 32; total = 92
  assert.equal(unitJson.transaction.total_amount, 92);

  // 5. Morning Galla Briefing ("Aaj kya dhyan rakhna hai?")
  const briefRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'Aaj kya dhyan rakhna hai?' }),
  });
  assert.equal(briefRes.status, 200);
  const briefJson = await briefRes.json();
  assert.equal(briefJson.intent, 'briefing');
  assert.ok(briefJson.briefing.expiring_tomorrow.length >= 3);
  assert.ok(briefJson.briefing.low_stock.length >= 4);
  assert.ok(briefJson.briefing.dead_stock.length >= 2);

  // 6. Supplier Bill OCR + Commit dated inventory batches
  const ocrRes = await app.request('/api/bill/ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sampleId: 'sample-bill-1' }),
  });
  assert.equal(ocrRes.status, 200);
  const ocrJson = await ocrRes.json();
  assert.equal(ocrJson.parsed.items.length, 4);

  const commitRes = await app.request('/api/bill/commit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      supplier_id: ocrJson.parsed.supplier_id,
      invoice_no: ocrJson.parsed.invoice_no,
      items: ocrJson.parsed.items.map((i) => ({
        sku_id: i.matched_sku_id,
        qty: i.qty,
        unit_cost: i.unit_cost,
        expiry_date: i.expiry_date,
      })),
    }),
  });
  assert.equal(commitRes.status, 200);
  const commitJson = await commitRes.json();
  assert.equal(commitJson.ok, true);

  // 7. 1-Command Supplier-Grouped WhatsApp Restock
  const restockRes = await app.request('/api/restock/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(restockRes.status, 200);
  const restockJson = await restockRes.json();
  assert.ok(restockJson.groups.length >= 2);
  assert.ok(restockJson.groups[0].whatsapp_url.startsWith('https://wa.me/'));

  // 8. CRM Khata Customer creation + Payment recording via billing_khata_mcp
  const addCustRes = await app.request('/api/crm/customers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Verma ji', phone: '+919870099999', address: 'Flat 405', credit_limit: 4000 }),
  });
  assert.equal(addCustRes.status, 200);
  const addCustJson = await addCustRes.json();
  assert.equal(addCustJson.customer.name, 'Verma ji');

  const payRes = await app.request('/api/crm/payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer_name: 'Sharma ji', amount: 100 }),
  });
  assert.equal(payRes.status, 200);
  const payJson = await payRes.json();
  assert.equal(payJson.ok, true);

  // 8.5 Natural-language stock & Khata queries for Unified Assistant chat
  const stockQueryRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'Amul doodh kitna bacha hai?' }),
  });
  assert.equal(stockQueryRes.status, 200);
  const stockQueryJson = await stockQueryRes.json();
  assert.equal(stockQueryJson.intent, 'query');
  assert.equal(stockQueryJson.queryData.kind, 'sku_lookup');
  assert.ok(stockQueryJson.queryData.skus.length >= 1);

  const khataQueryRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'Patel bhai ne mere se kya kya liya tha mujhe list karke dikhao.' }),
  });
  assert.equal(khataQueryRes.status, 200);
  const khataQueryJson = await khataQueryRes.json();
  assert.equal(khataQueryJson.intent, 'query');
  assert.equal(khataQueryJson.queryData.kind, 'customer_history');
  assert.equal(khataQueryJson.queryData.customer.name, 'Patel Bhai');
  assert.ok(khataQueryJson.queryData.invoices.length >= 1);

  // 8.55 Voice/AI Customer Creation + Inline Detail Update + Undo Delete via billing_khata_mcp
  const voiceAddCustRes = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'Add a customer named K. R. Joshi to the list.' }),
  });
  assert.equal(voiceAddCustRes.status, 200);
  const voiceAddCustJson = await voiceAddCustRes.json();
  assert.equal(voiceAddCustJson.intent, 'create_customer');
  assert.equal(voiceAddCustJson.createdCustomer.name, 'K. R. Joshi');
  assert.ok(voiceAddCustJson.createdCustomer.id > 0);

  const patchCustRes = await app.request(`/api/crm/customers/${voiceAddCustJson.createdCustomer.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: '+919822110099',
      email: 'kr.joshi@example.com',
      address: 'FC Road, Pune',
      gstin: '27AABCU9603R1ZM',
      credit_limit: 7500,
    }),
  });
  assert.equal(patchCustRes.status, 200);
  const patchCustJson = await patchCustRes.json();
  assert.equal(patchCustJson.customer.phone, '+919822110099');
  assert.equal(patchCustJson.customer.email, 'kr.joshi@example.com');
  assert.equal(patchCustJson.customer.address, 'FC Road, Pune');
  assert.equal(patchCustJson.customer.gstin, '27AABCU9603R1ZM');
  assert.equal(patchCustJson.customer.credit_limit, 7500);

  // 8.56 Shop Profile (Shop Name + GSTIN) & MRP-Inclusive Category GST Billing
  const shopSaveRes = await app.request('/api/shop-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      shopName: 'Shree Ganesh Supermart',
      gstin: '27AABCT1234F1Z5',
      address: 'Shop 12, FC Road, Pune',
      phone: '+919820012345',
      email: 'billing@ganeshmart.in',
      stateName: 'Maharashtra (27)',
    }),
  });
  assert.equal(shopSaveRes.status, 200);
  const shopSaveJson = await shopSaveRes.json();
  assert.equal(shopSaveJson.shopProfile.shopName, 'Shree Ganesh Supermart');
  assert.equal(shopSaveJson.shopProfile.gstin, '27AABCT1234F1Z5');

  const gstSkuRes = await app.request('/api/inventory/skus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Ariel Matic Liquid 1L',
      category: 'Household',
      base_unit: 'bottle',
      selling_price: 236,
      cost_price: 195,
      opening_qty: 10,
      supplier_id: 1,
    }),
  });
  assert.equal(gstSkuRes.status, 200);
  const gstSkuJson = await gstSkuRes.json();
  assert.equal(gstSkuJson.gst_rate, 18);
  assert.equal(gstSkuJson.hsn_code, '3402');

  const directInvRes = await app.request('/api/invoices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customer_id: voiceAddCustJson.createdCustomer.id,
      customer_name: 'K. R. Joshi',
      items: [{ sku_id: gstSkuJson.sku_id, qty: 1 }],
    }),
  });
  assert.equal(directInvRes.status, 200);
  const directInvJson = await directInvRes.json();
  // MRP ₹236 inclusive of 18% GST => ₹200.00 Taxable + ₹18.00 CGST + ₹18.00 SGST = ₹236.00 exact
  assert.equal(directInvJson.subtotal, 200);
  assert.equal(directInvJson.cgst_amount, 18);
  assert.equal(directInvJson.sgst_amount, 18);
  assert.equal(directInvJson.total_amount, 236);

  const delCustRes = await app.request(`/api/crm/customers/${voiceAddCustJson.createdCustomer.id}`, {
    method: 'DELETE',
  });
  assert.equal(delCustRes.status, 200);
  const delCustJson = await delCustRes.json();
  assert.equal(delCustJson.deleted, true);

  // 8.6 Odoo ERP endpoints + Live MCP Topology probe
  const newSkuRes = await app.request('/api/inventory/skus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Amul Masti Dahi 400g',
      category: 'Dairy',
      base_unit: 'cup',
      selling_price: 45,
      cost_price: 38,
      reorder_point: 5,
      opening_qty: 12,
      shelf_life_days: 5,
      supplier_id: 1,
    }),
  });
  assert.equal(newSkuRes.status, 200);
  const newSku = await newSkuRes.json();
  assert.equal(newSku.ok, true);

  const adjRes = await app.request('/api/inventory/adjust', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sku_id: newSku.sku_id, qty_delta: -2, move_type: 'scrap', reason: 'Damaged' }),
  });
  assert.equal(adjRes.status, 200);

  const dealRes = await app.request('/api/crm/deals', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Bulk Cafe Contract', customer_name: 'Sharma ji', expected_revenue: 9000 }),
  });
  assert.equal(dealRes.status, 200);
  const deal = await dealRes.json();
  const moveRes = await app.request(`/api/crm/deals/${deal.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage: 'won' }),
  });
  assert.equal(moveRes.status, 200);

  const soRes = await app.request('/api/sales/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customer_name: 'Sharma ji', items: [{ sku_id: 1, qty: 2 }] }),
  });
  assert.equal(soRes.status, 200);
  const so = await soRes.json();
  assert.equal((await app.request(`/api/sales/orders/${so.id}/confirm`, { method: 'POST' })).status, 200);
  const invRes = await app.request(`/api/sales/orders/${so.id}/invoice`, { method: 'POST' });
  assert.equal(invRes.status, 200);
  const inv = await invRes.json();
  assert.equal((await app.request(`/api/invoices/${inv.id}/pay`, { method: 'POST' })).status, 200);

  const staffRes = await app.request('/api/addons/staff');
  assert.equal(staffRes.status, 200);
  const staff = await staffRes.json();
  assert.ok(staff.employees.length >= 3);
  const punchRes = await app.request('/api/addons/staff/2/punch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'out' }),
  });
  assert.equal(punchRes.status, 200);
  const fridgeRes = await app.request('/api/addons/fridges');
  assert.equal(fridgeRes.status, 200);
  const fridges = await fridgeRes.json();
  assert.equal(fridges.fridges.length, 3);
  const paired = await app.request('/api/addons/fridges', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Shop deep freezer 2', kind: 'deep_freezer', location: 'Back store' }),
  });
  assert.equal(paired.status, 200);
  const pairedJson = await paired.json();
  assert.ok(pairedJson.fridges.some((unit) => unit.kind === 'deep_freezer' && unit.name === 'Shop deep freezer 2'));
  const assign = await app.request('/api/inventory/skus/1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fridge_id: 3 }),
  });
  assert.equal(assign.status, 200);
  const blocked = await app.request('/api/inventory/skus/6', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fridge_id: 3 }),
  });
  assert.equal(blocked.status, 400);
  assert.ok(fridges.fridges.some((unit) => unit.door_open));

  const cctvRes = await app.request('/api/addons/cctv');
  assert.equal(cctvRes.status, 200);
  const cctv = await cctvRes.json();
  assert.equal(cctv.cameras.length, 3);
  assert.ok(cctv.openAlertCount >= 1);
  const scanRes = await app.request('/api/addons/cctv/scan', { method: 'POST', body: '{}' });
  assert.equal(scanRes.status, 200);
  const dismissed = await app.request(`/api/addons/cctv/alerts/${cctv.alerts.find((a) => a.status === 'open').id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'dismissed' }),
  });
  assert.equal(dismissed.status, 200);

  const fridgeTools = await app.request('/api/system/invoke-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ server: 'inventory_mcp', tool: 'list_fridges', args: {} }),
  });
  assert.equal(fridgeTools.status, 200);
  assert.match((await fridgeTools.json()).summary, /Fridge Watch/);
  const staffTools = await app.request('/api/system/invoke-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      server: 'billing_khata_mcp',
      tool: 'punch_employee',
      args: { employee_name: 'Sunita', action: 'out' },
    }),
  });
  assert.equal(staffTools.status, 200);
  const cctvTools = await app.request('/api/system/invoke-mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ server: 'restock_mcp', tool: 'get_cctv_snapshot', args: {} }),
  });
  assert.equal(cctvTools.status, 200);
  const voiceFridge = await app.request('/api/voice/command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript: 'fridge temperature check' }),
  });
  assert.equal(voiceFridge.status, 200);
  assert.equal((await voiceFridge.json()).intent, 'fridge_watch');

  const topoRes = await app.request('/api/system/topology');
  assert.equal(topoRes.status, 200);
  const topo = await topoRes.json();
  assert.equal(topo.mcpServers.length, 3);
  assert.ok(topo.mcpServers.every((s) => s.status === 'online' && s.tools.length >= 3));

  // 8.7 QR & Barcode Scanner Auto-Billing POS checkout (EAN-13 + FEFO + GST Invoice)
  const scanCheckoutRes = await app.request('/api/addons/scanner/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ code: '8901000000001', qty: 2 }],
      payment_mode: 'sale_upi',
      generate_gst_invoice: true,
    }),
  });
  assert.equal(scanCheckoutRes.status, 200);
  const scanCheckoutJson = await scanCheckoutRes.json();
  assert.equal(scanCheckoutJson.ok, true);
  assert.ok(scanCheckoutJson.transaction.id > 0);
  assert.ok(scanCheckoutJson.invoice.invoice_number.startsWith('POS-2026-'));
  assert.equal(scanCheckoutJson.total_amount, scanCheckoutJson.transaction.total_amount);
  assert.ok(scanCheckoutJson.invoice.sales_order_id > 0);
  const afterPos = await (await app.request('/api/dashboard')).json();
  assert.ok(afterPos.invoices.some((inv) => inv.id === scanCheckoutJson.invoice.id));
  assert.ok(afterPos.salesOrders.some((order) => order.id === scanCheckoutJson.invoice.sales_order_id));
  assert.ok(afterPos.transactions.some((tx) => tx.id === scanCheckoutJson.transaction.id));
  const enableRes = await app.request('/api/addons/scanner/enable', { method: 'POST', body: '{}' });
  assert.equal(enableRes.status, 200);
  const patched = await app.request('/api/inventory/skus/1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ barcode: '9900000000001' }),
  });
  assert.equal(patched.status, 200);
  const byStored = await app.request('/api/addons/scanner/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ code: '9900000000001', qty: 1 }],
      payment_mode: 'sale_cash',
      generate_gst_invoice: true,
    }),
  });
  assert.equal(byStored.status, 200);

  const overStock = await app.request('/api/addons/scanner/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [{ sku_id: 1, qty: 100000 }],
      payment_mode: 'sale_cash',
      generate_gst_invoice: false,
    }),
  });
  assert.equal(overStock.status, 409);
  const overStockJson = await overStock.json();
  assert.match(overStockJson.error, /out of stock|left/);

  // 9. One-click Reset Demo Data
  const resetRes = await app.request('/api/demo/reset', { method: 'POST', body: '{}' });
  assert.equal(resetRes.status, 200);

  db.close();
});

test('parseKeyPool & getRotatedKeyOrder support 0..N keys without leaking secrets', () => {
  assert.deepEqual(parseKeyPool(undefined, '', ['  ']), []);
  assert.deepEqual(parseKeyPool('single-key'), ['single-key']);
  assert.deepEqual(
    parseKeyPool('k1, k2\nk3\r\nk2 , k4'),
    ['k1', 'k2', 'k3', 'k4']
  );
  assert.deepEqual(
    parseKeyPool(['alpha', 'beta, gamma'], 'gamma\ndelta'),
    ['alpha', 'beta', 'gamma', 'delta']
  );

  assert.deepEqual(getRotatedKeyOrder([]), []);

  const single = getRotatedKeyOrder(['only-secret-key']);
  assert.deepEqual(single, [{ key: 'only-secret-key', slotLabel: 'Server Key' }]);

  const singleCustom = getRotatedKeyOrder(['only-secret-key'], { singleLabel: 'Custom Key' });
  assert.deepEqual(singleCustom, [{ key: 'only-secret-key', slotLabel: 'Custom Key' }]);

  const rotated3 = getRotatedKeyOrder(['secret-1', 'secret-2', 'secret-3'], { startIndex: 1 });
  assert.deepEqual(rotated3, [
    { key: 'secret-2', slotLabel: 'Key #2/3' },
    { key: 'secret-3', slotLabel: 'Key #3/3' },
    { key: 'secret-1', slotLabel: 'Key #1/3' },
  ]);

  const rotated5 = getRotatedKeyOrder(['s1', 's2', 's3', 's4', 's5'], { startIndex: 3 });
  assert.deepEqual(
    rotated5.map((x) => x.slotLabel),
    ['Key #4/5', 'Key #5/5', 'Key #1/5', 'Key #2/5', 'Key #3/5']
  );
  for (const slot of rotated5) {
    assert.ok(!slot.slotLabel.includes(slot.key));
  }
});

test('buildSystemPrompt includes multilingual guidance and optional userName', () => {
  const promptWithUser = buildSystemPrompt([], [], 'Aarav');
  assert.ok(promptWithUser.includes('Aarav'));
  for (const lang of ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Bengali', 'Gujarati', 'Kannada']) {
    assert.ok(promptWithUser.includes(lang), `Prompt should mention ${lang}`);
  }
  assert.ok(promptWithUser.includes('never restrict responses to Hinglish'));

  const promptAnon = buildSystemPrompt([], []);
  assert.ok(!promptAnon.includes('You are speaking with'));
});

test('Live AI multi-key failover rotates Gemini pool and reserves Sarvam 105B for worst-case fallback', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  const origFetch = globalThis.fetch;
  const origRandom = Math.random;

  try {
    Math.random = () => 0;

    // Case A: Gemini Key #1 hits 429 -> rotates to Gemini Key #2 on gemini-3.8-flash; Sarvam is never called.
    const calledUrlsA = [];
    let capturedSystemPrompt = '';
    globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrlsA.push(url);
      if (url.includes('generativelanguage.googleapis.com')) {
        const body = JSON.parse(String(init?.body || '{}'));
        capturedSystemPrompt = body.systemInstruction?.parts?.[0]?.text || '';
        if (url.includes('gem-secret-alpha')) {
          return new Response(JSON.stringify({ error: { message: 'rate limited' } }), {
            status: 429,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: {
                        name: 'execute_sale',
                        args: {
                          payment_mode: 'sale_cash',
                          items: [{ sku_query: 'Amul Taaza Toned Milk 500ml', quantity: 1 }],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected upstream URL in Case A: ${url}`);
    };

    const resA = await app.request('/api/voice/command', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'gem-secret-alpha, gem-secret-beta',
        'x-sarvam-key': 'sarvam-unused-secret',
        'x-user-name': 'Ananya',
      },
      body: JSON.stringify({ transcript: '1 Amul doodh cash' }),
    });
    assert.equal(resA.status, 200);
    const jsonA = await resA.json();
    assert.equal(jsonA.mode, 'live_ai');
    assert.equal(jsonA.intent, 'sale');
    assert.ok(capturedSystemPrompt.includes('Ananya'));
    assert.equal(jsonA.modelTelemetry.providerUsed, 'gemini');
    assert.equal(jsonA.modelTelemetry.modelUsed, 'gemini-3.8-flash');
    assert.equal(jsonA.modelTelemetry.keySlot, 'Key #2/2');
    assert.equal(jsonA.modelTelemetry.didFailover, true);
    assert.equal(jsonA.modelTelemetry.attempts.length, 2);
    assert.equal(jsonA.modelTelemetry.attempts[0].status, 'failed');
    assert.equal(jsonA.modelTelemetry.attempts[0].keySlot, 'Key #1/2');
    assert.equal(jsonA.modelTelemetry.attempts[1].status, 'ok');
    assert.equal(jsonA.modelTelemetry.attempts[1].keySlot, 'Key #2/2');
    assert.ok(!calledUrlsA.some((u) => u.includes('sarvam.ai')));
    const serializedA = JSON.stringify(jsonA);
    assert.ok(!serializedA.includes('gem-secret-alpha'));
    assert.ok(!serializedA.includes('gem-secret-beta'));
    assert.ok(!serializedA.includes('sarvam-unused-secret'));

    // Case B: Gemini, OpenRouter, and Groq all fail -> escalates to Sarvam 105B key pool.
    const sarvamHeadersSeen = [];
    globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response('rate limit', { status: 429 });
      }
      if (url.includes('openrouter.ai')) {
        return new Response('unavailable', { status: 503 });
      }
      if (url.includes('api.groq.com')) {
        return new Response('rate limit', { status: 429 });
      }
      if (url.includes('https://api.sarvam.ai/v1/chat/completions')) {
        const headers = new Headers(init?.headers);
        const subKey = headers.get('api-subscription-key') || '';
        sarvamHeadersSeen.push(subKey);
        if (subKey === 'sarvam-pool-1') {
          return new Response('rate limit', { status: 429 });
        }
        return new Response(
          JSON.stringify({
            model: 'sarvam-105b',
            choices: [
              {
                message: {
                  content: 'Hello Ananya, all store stock levels look healthy today.',
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected upstream URL in Case B: ${url}`);
    };

    const resB = await app.request('/api/voice/command', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'gem-fail-key',
        'x-openrouter-key': 'or-fail-key',
        'x-groq-key': 'groq-fail-key',
        'x-sarvam-key': 'sarvam-pool-1, sarvam-pool-2',
        'x-user-name': 'Ananya',
      },
      body: JSON.stringify({ transcript: 'How is store stock looking today?' }),
    });
    assert.equal(resB.status, 200);
    const jsonB = await resB.json();
    assert.equal(jsonB.mode, 'live_ai');
    assert.equal(jsonB.intent, 'chat');
    assert.deepEqual(sarvamHeadersSeen, ['sarvam-pool-1', 'sarvam-pool-2']);
    assert.equal(jsonB.modelTelemetry.providerUsed, 'sarvam');
    assert.equal(jsonB.modelTelemetry.modelUsed, 'sarvam-105b');
    assert.equal(jsonB.modelTelemetry.keySlot, 'Key #2/2');
    assert.equal(jsonB.modelTelemetry.didFailover, true);
    assert.ok(jsonB.modelTelemetry.attempts.some((a) => a.provider === 'gemini' && a.status === 'failed'));
    assert.ok(jsonB.modelTelemetry.attempts.some((a) => a.provider === 'openrouter' && a.status === 'failed'));
    assert.ok(jsonB.modelTelemetry.attempts.some((a) => a.provider === 'groq' && a.status === 'failed'));
    assert.ok(jsonB.modelTelemetry.attempts.some((a) => a.provider === 'sarvam' && a.status === 'ok'));
    const serializedB = JSON.stringify(jsonB);
    for (const secret of ['gem-fail-key', 'or-fail-key', 'groq-fail-key', 'sarvam-pool-1', 'sarvam-pool-2']) {
      assert.ok(!serializedB.includes(secret), `Response leaked secret ${secret}`);
    }
  } finally {
    globalThis.fetch = origFetch;
    Math.random = origRandom;
    db.close();
  }
});

test('Module-scope reusable Hono app isolates per-request DB & envSettings bindings', async () => {
  const dbA = new SqliteAdapter(':memory:');
  const dbB = new SqliteAdapter(':memory:');
  await dbA.ensureSeeded();
  await dbB.ensureSeeded();

  const reusableApp = createApp({
    getDb: (c) => c.env.db,
    getEnvSettings: (c) => c.env.envSettings,
    mcpConfig: { useInProcessWorkerDispatch: true },
  });

  const resA = await reusableApp.fetch(new Request('http://local/api/health'), {
    db: dbA,
    envSettings: {
      geminiApiKeys: ['k1', 'k2', 'k3'],
      hideKeySettings: true,
    },
  });
  assert.equal(resA.status, 200);
  const bodyA = await resA.json();
  assert.equal(bodyA.ai.mode, 'live_ai');
  assert.equal(bodyA.ai.managedByServer, true);
  assert.deepEqual(bodyA.ai.keyPoolCounts, { gemini: 3, openrouter: 0, groq: 0, sarvam: 0 });

  const resB = await reusableApp.fetch(new Request('http://local/api/health'), {
    db: dbB,
    envSettings: {},
  });
  assert.equal(resB.status, 200);
  const bodyB = await resB.json();
  assert.equal(bodyB.ai.mode, 'zero_key_demo');
  assert.equal(bodyB.ai.managedByServer, false);
  assert.deepEqual(bodyB.ai.keyPoolCounts, { gemini: 0, openrouter: 0, groq: 0, sarvam: 0 });

  dbA.close();
  dbB.close();
});

test('New MCP tools, REST CRUD routes, voice hardening, and MCP playground', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    // 1. Topology exposes toolDetails + sampleArgs
    const topoRes = await app.request('/api/system/topology');
    assert.equal(topoRes.status, 200);
    const topo = await topoRes.json();
    for (const srv of topo.mcpServers) {
      assert.ok(Array.isArray(srv.toolDetails) && srv.toolDetails.length >= 3);
      assert.ok(srv.toolDetails.every((t) => typeof t.name === 'string' && typeof t.sampleArgs === 'object'));
    }

    // 2. POST /api/system/invoke-mcp: create_sku, add_stock_batch, deduct_stock_fefo, create_supplier
    const badInvoke = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ server: 'unknown_mcp', tool: 'foo' }),
    });
    assert.equal(badInvoke.status, 400);

    const createSkuInvoke = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'inventory_mcp',
        tool: 'create_sku',
        args: {
          name: 'Good Day Cashew Biscuits 100g',
          category: 'Bakery',
          base_unit: 'pack',
          selling_price: 25,
          opening_qty: 10,
        },
      }),
    });
    assert.equal(createSkuInvoke.status, 200);
    const createdSkuData = await createSkuInvoke.json();
    assert.equal(createdSkuData.ok, true);
    assert.equal(createdSkuData.data.sku.gst_rate, 5);
    assert.equal(createdSkuData.data.sku.total_stock, 10);

    const addBatchInvoke = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'inventory_mcp',
        tool: 'add_stock_batch',
        args: {
          sku_query: 'Good Day Cashew Biscuits 100g',
          qty: 15,
          unit_cost: 20,
          expiry_date: '2027-06-30',
        },
      }),
    });
    assert.equal(addBatchInvoke.status, 200);
    const addBatchJson = await addBatchInvoke.json();
    assert.equal(addBatchJson.data.new_total_stock, 25);

    const deductInvoke = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'inventory_mcp',
        tool: 'deduct_stock_fefo',
        args: {
          sku_query: 'Good Day Cashew Biscuits 100g',
          quantity: 2,
        },
      }),
    });
    assert.equal(deductInvoke.status, 200);
    const deductJson = await deductInvoke.json();
    assert.ok(deductJson.sqliteDiff.some((d) => d.table === 'stock_moves' && d.after?.move_type === 'sale'));

    const createSupInvoke = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'restock_mcp',
        tool: 'create_supplier',
        args: {
          name: 'Everest Spice Depot',
          contact_name: 'Karan',
          whatsapp_phone: '+919820011199',
          category: 'Spices',
          lead_time_days: 2,
        },
      }),
    });
    assert.equal(createSupInvoke.status, 200);
    const supInvokeJson = await createSupInvoke.json();
    assert.equal(supInvokeJson.data.supplier.name, 'Everest Spice Depot');
    assert.equal(supInvokeJson.data.already_existed, false);

    // 3. Supplier CRUD REST endpoints (/api/suppliers)
    const delReferencedRes = await app.request('/api/suppliers/1', { method: 'DELETE' });
    assert.equal(delReferencedRes.status, 400);

    const postSupRes = await app.request('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Deccan Beverages',
        contact_name: 'Arjun',
        whatsapp_phone: '+919820077788',
        category: 'Beverages',
        lead_time_days: 2,
      }),
    });
    assert.equal(postSupRes.status, 200);
    const postSupJson = await postSupRes.json();
    assert.equal(postSupJson.supplier.name, 'Deccan Beverages');

    const patchSupRes = await app.request(`/api/suppliers/${postSupJson.supplier.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lead_time_days: 3, contact_name: 'Arjun Rao' }),
    });
    assert.equal(patchSupRes.status, 200);
    const patchSupJson = await patchSupRes.json();
    assert.equal(patchSupJson.supplier.lead_time_days, 3);
    assert.equal(patchSupJson.supplier.contact_name, 'Arjun Rao');

    const delSupRes = await app.request(`/api/suppliers/${postSupJson.supplier.id}`, {
      method: 'DELETE',
    });
    assert.equal(delSupRes.status, 200);
    const delSupJson = await delSupRes.json();
    assert.equal(delSupJson.deleted, true);

    // 4. PATCH /api/inventory/skus/:id & PATCH /api/inventory/batches/:id
    const patchSkuRes = await app.request('/api/inventory/skus/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selling_price: 30, gst_rate: 5, reorder_point: 14 }),
    });
    assert.equal(patchSkuRes.status, 200);
    const patchSkuJson = await patchSkuRes.json();
    assert.equal(Number(patchSkuJson.sku.selling_price), 30);
    assert.equal(Number(patchSkuJson.sku.gst_rate), 5);

    const patchBatchRes = await app.request(`/api/inventory/batches/${addBatchJson.data.batch.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ qty_remaining: 20, notes: 'Cycle count adjustment' }),
    });
    assert.equal(patchBatchRes.status, 200);
    const patchBatchJson = await patchBatchRes.json();
    assert.equal(Number(patchBatchJson.batch.qty_remaining), 20);
    assert.equal(patchBatchJson.qty_delta, 5);

    // 5. Bill commit with create_if_missing + sku_id: 0 -> creates SKU + logs stock_moves receipt
    const commitNewSkuRes = await app.request('/api/bill/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: 3,
        invoice_no: 'OCR-NEW-9001',
        items: [
          {
            sku_id: 0,
            create_if_missing: true,
            sku_name: 'Haldiram Bhujia 200g',
            category: 'Snacks',
            base_unit: 'pack',
            selling_price: 55,
            qty: 12,
            unit_cost: 44,
            expiry_date: '2027-04-30',
          },
        ],
      }),
    });
    assert.equal(commitNewSkuRes.status, 200);
    const commitNewSkuJson = await commitNewSkuRes.json();
    assert.equal(commitNewSkuJson.ok, true);
    assert.equal(commitNewSkuJson.batches.length, 1);
    assert.equal(commitNewSkuJson.batches[0].sku_name, 'Haldiram Bhujia 200g');

    // 6. CRM payment & Invoice pay with payment_method
    const crmPayRes = await app.request('/api/crm/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Sharma ji', amount: 50, payment_method: 'UPI' }),
    });
    assert.equal(crmPayRes.status, 200);
    const crmPayJson = await crmPayRes.json();
    assert.ok(crmPayJson.summary.includes('(via UPI)'));
    assert.equal(crmPayJson.data.payment_method, 'UPI');

    const newInvRes = await app.request('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Sharma ji', items: [{ sku_id: 1, qty: 2 }] }),
    });
    assert.equal(newInvRes.status, 200);
    const newInvJson = await newInvRes.json();
    const payInvRes = await app.request(`/api/invoices/${newInvJson.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: 'Cash' }),
    });
    assert.equal(payInvRes.status, 200);
    const payInvJson = await payInvRes.json();
    assert.equal(payInvJson.payment_method, 'Cash');
    assert.ok(payInvJson.summary.includes('via Cash'));

    const dashCheck = await (await app.request('/api/dashboard')).json();
    assert.ok(
      dashCheck.transactions.some(
        (t) => t.tx_type === 'sale_cash' && t.summary.includes(newInvJson.invoice_number) && t.summary.includes('via Cash')
      )
    );
    assert.ok(
      dashCheck.stockMoves.some((m) => m.move_type === 'sale' && m.sku_name === 'Good Day Cashew Biscuits 100g')
    );
    assert.ok(
      dashCheck.stockMoves.some((m) => m.move_type === 'receipt' && m.sku_name === 'Haldiram Bhujia 200g')
    );

    // 7. Voice commands for add_stock & create_supplier
    const voiceAddStockRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Add 15 pouches of Amul milk expiring 2026-12-05' }),
    });
    assert.equal(voiceAddStockRes.status, 200);
    const voiceAddStockJson = await voiceAddStockRes.json();
    assert.equal(voiceAddStockJson.intent, 'add_stock');
    assert.ok(voiceAddStockJson.traces.some((t) => t.tool === 'add_stock_batch'));

    const voiceNewSkuRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Add 20 packs of Oreo Biscuit at ₹30' }),
    });
    assert.equal(voiceNewSkuRes.status, 200);
    const voiceNewSkuJson = await voiceNewSkuRes.json();
    assert.equal(voiceNewSkuJson.intent, 'add_stock');
    assert.ok(voiceNewSkuJson.traces.some((t) => t.tool === 'create_sku'));

    const voiceAddSupRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: 'Add supplier Metro Wholesale phone 9820012345 category Beverages',
      }),
    });
    assert.equal(voiceAddSupRes.status, 200);
    const voiceAddSupJson = await voiceAddSupRes.json();
    assert.equal(voiceAddSupJson.intent, 'create_supplier');
    assert.ok(voiceAddSupJson.traces.some((t) => t.tool === 'create_supplier'));

    // 8. Voice sale hardening: unmatched SKU via LLM tool call returns friendly 200, not 500
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: {
                        name: 'execute_sale',
                        args: {
                          payment_mode: 'sale_cash',
                          items: [{ sku_query: 'Unicorn Magic Powder', quantity: 2 }],
                        },
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );

      const unknownSaleRes = await app.request('/api/voice/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-gemini-key': 'gem-test-key',
        },
        body: JSON.stringify({ transcript: 'Sell 2 Unicorn Magic Powder cash' }),
      });
      assert.equal(unknownSaleRes.status, 200);
      const unknownSaleJson = await unknownSaleRes.json();
      assert.equal(unknownSaleJson.intent, 'sale');
      assert.ok(unknownSaleJson.spokenReply.includes('Unicorn Magic Powder'));
      assert.ok(unknownSaleJson.confirmationCard.confidenceFlags.some((f) => f.severity === 'amber'));
    } finally {
      globalThis.fetch = origFetch;
    }
  } finally {
    db.close();
  }
});

test('Gemini Vision multimodal OCR parses document_type, expiry dates, raw_text & assistant_suggestion', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();
  const origFetch = globalThis.fetch;

  try {
    // Verify date normalizer directly
    const dmy = normalizeExpiryDate('15/03/2027');
    assert.equal(dmy.expiryDate, '2027-03-15');
    assert.equal(dmy.expirySource, 'printed');

    const mmyyyy = normalizeExpiryDate('02/2027');
    assert.equal(mmyyyy.expiryDate, '2027-02-28');
    assert.equal(mmyyyy.expirySource, 'printed');

    const bestBefore = normalizeExpiryDate('Best before 6 months', '2026-01-10');
    assert.equal(bestBefore.expiryDate, '2026-07-10');
    assert.equal(bestBefore.expirySource, 'printed');

    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      assert.ok(url.includes('generativelanguage.googleapis.com'));
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      document_type: 'product_label',
                      raw_text: 'MAGGI 2-Minute Noodles 70g | MRP Rs.14 | EXP: 15/03/2027',
                      supplier_name: 'Nestle India',
                      invoice_no: 'LBL-2026-77',
                      invoice_date: '2026-11-29',
                      assistant_suggestion: 'Add 10 packs of Maggi to stock expiring 2027-03-15',
                      items: [
                        {
                          raw_text: 'Maggi 2-Minute Masala Noodles 70g x 10',
                          matched_sku_id: 12,
                          matched_sku_name: 'Maggi 2-Minute Masala Noodles 70g',
                          qty: 10,
                          unit: 'pack',
                          unit_cost: 12,
                          selling_price: 14,
                          expiry_date: '15/03/2027',
                          expiry_source: 'printed',
                          confidence: 0.97,
                          amber_flags: [],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const directVision = await extractDocumentWithGeminiVision({
      imageBase64: 'ZmFrZS1pbWFnZQ==',
      mimeType: 'image/png',
      skus: [],
      geminiApiKeys: ['gem-vision-key'],
    });
    assert.ok(directVision);
    assert.equal(directVision.source_mode, 'gemini_vision');
    assert.equal(directVision.document_type, 'product_label');
    assert.equal(directVision.items[0].expiry_date, '2027-03-15');

    const ocrRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'gem-vision-key',
      },
      body: JSON.stringify({
        imageBase64: 'data:image/jpeg;base64,ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
        filename: 'maggi-label.jpg',
      }),
    });
    assert.equal(ocrRes.status, 200);
    const ocrJson = await ocrRes.json();
    assert.equal(ocrJson.parsed.source_mode, 'gemini_vision');
    assert.equal(ocrJson.parsed.document_type, 'product_label');
    assert.ok(ocrJson.parsed.ocr_engine.startsWith('Gemini Vision'));
    assert.ok(ocrJson.parsed.raw_text.includes('MAGGI'));
    assert.equal(ocrJson.parsed.assistant_suggestion, 'Add 10 packs of Maggi to stock expiring 2027-03-15');
    assert.equal(ocrJson.parsed.items[0].matched_sku_id, 12);
    assert.equal(ocrJson.parsed.items[0].expiry_date, '2027-03-15');
    assert.equal(ocrJson.parsed.items[0].expiry_source, 'printed');

    // Verify Sarvam Vision 2.1 OCR runs FIRST when both Sarvam & Gemini keys exist, and falls back to Gemini on failure
    const ocrCallOrder = [];
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      ocrCallOrder.push(url);
      if (url.includes('https://api.sarvam.ai/doc-ai/v1/job/parse')) {
        return new Response(JSON.stringify({ job_id: 'job_sarvam_1', status: 'completed' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('https://api.sarvam.ai/doc-ai/v1/job/job_sarvam_1/results')) {
        return new Response(
          JSON.stringify({
            markdown: 'Amul Taaza Toned Milk 500ml | 12 pouches @ ₹25 | EXP: 2027-01-15',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Gemini should not be called when Sarvam Vision succeeds: ${url}`);
    };

    const sarvamFirstRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sarvam-key': 'sarvam-vision-key',
        'x-gemini-key': 'gem-backup-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
        filename: 'wholesale-bill.jpg',
      }),
    });
    assert.equal(sarvamFirstRes.status, 200);
    const sarvamFirstJson = await sarvamFirstRes.json();
    assert.equal(sarvamFirstJson.parsed.source_mode, 'sarvam_extract');
    assert.equal(sarvamFirstJson.parsed.ocr_engine, 'Sarvam Vision 2.1 OCR');
    assert.equal(sarvamFirstJson.parsed.items[0].qty, 12);
    assert.equal(sarvamFirstJson.parsed.items[0].unit_cost, 25);
    assert.equal(sarvamFirstJson.parsed.items[0].expiry_date, '2027-01-15');
    assert.equal(sarvamFirstJson.parsed.items[0].expiry_source, 'printed');
    assert.ok(ocrCallOrder.every((u) => u.includes('api.sarvam.ai')));

    // Now simulate Sarvam Vision failure -> automatic fallback to Gemini Vision
    const fallbackUrls = [];
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      fallbackUrls.push(url);
      if (url.includes('api.sarvam.ai')) {
        return new Response('service unavailable', { status: 503 });
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        document_type: 'product_label',
                        raw_text: 'Maggi 70g EXP 2027-04-01',
                        supplier_name: 'Nestle',
                        invoice_no: 'FB-1',
                        invoice_date: '2026-11-29',
                        assistant_suggestion: 'Add 5 Maggi',
                        items: [
                          {
                            raw_text: 'Maggi 5 pack',
                            matched_sku_id: 12,
                            matched_sku_name: 'Maggi 2-Minute Masala Noodles 70g',
                            qty: 5,
                            unit: 'pack',
                            unit_cost: 12,
                            expiry_date: '2027-04-01',
                            expiry_source: 'printed',
                            confidence: 0.94,
                            amber_flags: [],
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const fallbackRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sarvam-key': 'sarvam-down-key',
        'x-gemini-key': 'gem-fallback-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
      }),
    });
    assert.equal(fallbackRes.status, 200);
    const fallbackJson = await fallbackRes.json();
    assert.equal(fallbackJson.parsed.source_mode, 'gemini_vision');
    assert.ok(fallbackUrls.some((u) => u.includes('api.sarvam.ai')));
    assert.ok(fallbackUrls.some((u) => u.includes('generativelanguage.googleapis.com')));
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});

test('D1Adapter caches schema verification across warm instances, supports wipe/topup, and resets cleanly', async () => {
  const rawDb = new DatabaseSync(':memory:');
  rawDb.exec('PRAGMA foreign_keys = ON;');
  const executedSql = [];

  function createMockStatement(sql, params = []) {
    return {
      bind(...values) {
        return createMockStatement(sql, values);
      },
      async all() {
        const stmt = rawDb.prepare(sql);
        return { results: stmt.all(...params) };
      },
      async first() {
        const stmt = rawDb.prepare(sql);
        const row = stmt.get(...params);
        return row ?? null;
      },
      async run() {
        executedSql.push(sql);
        const stmt = rawDb.prepare(sql);
        const res = stmt.run(...params);
        return { meta: { changes: Number(res.changes ?? 0), last_row_id: Number(res.lastInsertRowid ?? 0) } };
      },
    };
  }

  const mockD1 = {
    prepare(query) {
      return createMockStatement(query);
    },
    async batch(statements) {
      const out = [];
      for (const s of statements) {
        out.push(await s.run());
      }
      return out;
    },
    async exec(query) {
      rawDb.exec(query);
    },
  };

  const coldAdapter = new D1Adapter(mockD1);
  await coldAdapter.resetDemoData();
  const coldAlterCount = executedSql.filter((s) => s.startsWith('ALTER TABLE')).length;
  assert.equal(coldAlterCount, 14);

  const countRow = await coldAdapter.get('SELECT COUNT(*) as cnt FROM skus');
  assert.equal(Number(countRow.cnt), 30);
  assert.equal(await coldAdapter.getStoreState(), 'seeded');

  // Warm request creates a fresh D1Adapter instance: should skip ALTER TABLE upgrades
  executedSql.length = 0;
  const warmAdapter = new D1Adapter(mockD1);
  await warmAdapter.ensureSeeded();
  const warmAlterCount = executedSql.filter((s) => s.startsWith('ALTER TABLE')).length;
  assert.equal(warmAlterCount, 0);

  // Wipe keeps store empty across fresh D1Adapter instances
  await warmAdapter.wipeAllData();
  assert.equal(await warmAdapter.getStoreState(), 'wiped');
  assert.equal(Number((await warmAdapter.get('SELECT COUNT(*) as cnt FROM skus')).cnt), 0);

  const afterWipeAdapter = new D1Adapter(mockD1);
  await afterWipeAdapter.ensureSeeded();
  assert.equal(Number((await afterWipeAdapter.get('SELECT COUNT(*) as cnt FROM skus')).cnt), 0);
  assert.equal(await afterWipeAdapter.getStoreState(), 'wiped');

  // Top-up populates full 30-SKU showcase and marks seeded
  const topUpCounts = await afterWipeAdapter.topUpDemoData();
  assert.equal(topUpCounts.skusCount, 30);
  assert.equal(topUpCounts.customersCount, 10);
  assert.equal(topUpCounts.suppliersCount, 6);
  assert.equal(topUpCounts.transactionsCount, 28);
  assert.equal(await afterWipeAdapter.getStoreState(), 'seeded');

  // resetDemoData resets module-level verification flag and re-runs upgrades + seed
  executedSql.length = 0;
  await warmAdapter.resetDemoData();
  const resetAlterCount = executedSql.filter((s) => s.startsWith('ALTER TABLE')).length;
  assert.equal(resetAlterCount, 14);

  rawDb.close();
});

function createPinTestHarness(adminResetPin) {
  const db = new SqliteAdapter(':memory:');
  const app = createApp({
    getDb: () => db,
    envSettings: adminResetPin !== undefined ? { adminResetPin } : {},
    mcpConfig: { useInProcessWorkerDispatch: true },
  });
  return { db, app };
}

test('ADMIN_RESET_PIN enforces 403/200 on wipe, seed, and demo reset without leaking the PIN', async () => {
  const secretPin = '8421';
  const { db, app } = createPinTestHarness(secretPin);
  try {
    await db.ensureSeeded();

    const healthRes = await app.request('/api/health');
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.adminPinConfigured, true);
    assert.equal(healthJson.storeState, 'seeded');
    assert.ok(!JSON.stringify(healthJson).includes(secretPin));

    const settingsRes = await app.request('/api/settings');
    assert.equal(settingsRes.status, 200);
    assert.ok(!JSON.stringify(await settingsRes.json()).includes(secretPin));

    const dashRes = await app.request('/api/dashboard');
    assert.equal(dashRes.status, 200);
    const dashJson = await dashRes.json();
    assert.equal(dashJson.adminPinConfigured, true);
    assert.equal(dashJson.storeState, 'seeded');
    assert.ok(!JSON.stringify(dashJson).includes(secretPin));

    // Wrong or missing PIN must return 403 across all admin & reset endpoints
    for (const [path, payload] of [
      ['/api/admin/database/wipe', {}],
      ['/api/admin/database/wipe', { confirm: 'CONFIRM' }],
      ['/api/admin/database/wipe', { pin: '0000' }],
      ['/api/admin/database/seed', {}],
      ['/api/admin/database/seed', { pin: 'wrong', mode: 'topup' }],
      ['/api/demo/reset', {}],
      ['/api/demo/reset', { pin: '9999' }],
    ]) {
      const res = await app.request(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 403, `Expected 403 for ${path} with ${JSON.stringify(payload)}`);
      const errBody = await res.json();
      assert.ok(!JSON.stringify(errBody).includes(secretPin));
    }

    // Valid PIN succeeds on wipe, topup seed, and demo reset
    const wipeOk = await app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: ` ${secretPin} ` }),
    });
    assert.equal(wipeOk.status, 200);
    assert.equal((await wipeOk.json()).state, 'wiped');

    const topUpOk = await app.request('/api/admin/database/seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: secretPin, mode: 'topup' }),
    });
    assert.equal(topUpOk.status, 200);
    const topUpJson = await topUpOk.json();
    assert.equal(topUpJson.state, 'seeded');
    assert.equal(topUpJson.counts.skusCount, 30);

    const resetOk = await app.request('/api/demo/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: secretPin }),
    });
    assert.equal(resetOk.status, 200);
    assert.equal((await resetOk.json()).state, 'seeded');
  } finally {
    db.close();
  }

  // Local dev mode without ADMIN_RESET_PIN: requires CONFIRM on /api/admin/database/*
  const devHarness = createPinTestHarness(undefined);
  try {
    await devHarness.db.ensureSeeded();
    const missingConfirm = await devHarness.app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(missingConfirm.status, 403);

    const withConfirm = await devHarness.app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'CONFIRM' }),
    });
    assert.equal(withConfirm.status, 200);
    assert.equal((await withConfirm.json()).state, 'wiped');
  } finally {
    devHarness.db.close();
  }
});

test('Wiped store persists empty state across refreshes and hardens all MCP tools & supplier FK paths', async () => {
  const { db, app } = createPinTestHarness('4321');
  try {
    await db.ensureSeeded();

    // Configure shop profile first
    const profileRes = await app.request('/api/shop-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopName: 'Kaveri Kirana Hub',
        gstin: '27AABCK1234L1Z9',
        address: 'MG Road, Pune',
        phone: '+919820011111',
        email: 'kaveri@shop.in',
        stateName: 'Maharashtra (27)',
      }),
    });
    assert.equal(profileRes.status, 200);

    // Wipe store (preserving shop_profile by default)
    const wipeRes = await app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '4321' }),
    });
    assert.equal(wipeRes.status, 200);

    // Subsequent ensureSeeded() / /api/health / /api/dashboard must NOT auto-reseed
    await db.ensureSeeded();
    assert.equal(await db.getStoreState(), 'wiped');

    const healthJson = await (await app.request('/api/health')).json();
    assert.equal(healthJson.storeState, 'wiped');

    const dashJson = await (await app.request('/api/dashboard')).json();
    assert.equal(dashJson.storeState, 'wiped');
    assert.equal(dashJson.shopProfile.shopName, 'Kaveri Kirana Hub');
    assert.equal(dashJson.skus.length, 0);
    assert.equal(dashJson.customers.length, 0);
    assert.equal(dashJson.suppliers.length, 0);
    assert.equal(dashJson.transactions.length, 0);
    assert.equal(dashJson.deals.length, 0);
    assert.equal(dashJson.salesOrders.length, 0);
    assert.equal(dashJson.invoices.length, 0);
    assert.equal(dashJson.stockMoves.length, 0);

    const dashTraceJson = await (await app.request('/api/dashboard?trace=1')).json();
    assert.equal(dashTraceJson.storeState, 'wiped');
    assert.equal(dashTraceJson.skus.length, 0);
    assert.equal(dashTraceJson.customers.length, 0);
    assert.equal(dashTraceJson.suppliers.length, 0);

    // Every read/query MCP tool across all 3 servers works cleanly on 0-row wiped DB
    for (const [server, tool, args] of [
      ['inventory_mcp', 'list_inventory', {}],
      ['inventory_mcp', 'lookup_sku', { query: 'amul' }],
      ['inventory_mcp', 'get_morning_briefing_data', {}],
      ['billing_khata_mcp', 'get_khata_ledger', {}],
      ['billing_khata_mcp', 'list_recent_transactions', { limit: 10 }],
      ['billing_khata_mcp', 'undo_last_transaction', {}],
      ['restock_mcp', 'list_suppliers', {}],
      ['restock_mcp', 'analyze_restock_needs', {}],
      ['restock_mcp', 'generate_whatsapp_restock_orders', {}],
    ]) {
      const invRes = await app.request('/api/system/invoke-mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ server, tool, args }),
      });
      assert.equal(invRes.status, 200, `Expected 200 for ${server}.${tool} on wiped DB`);
    }

    // deduct_stock_fefo on empty DB returns clean 400 error without crashing
    const emptyDeduct = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'inventory_mcp',
        tool: 'deduct_stock_fefo',
        args: { sku_query: 'milk', quantity: 1 },
      }),
    });
    assert.equal(emptyDeduct.status, 400);

    // Addons on wiped DB stay empty and do not crash or auto-reseed
    const cctvEmpty = await (await app.request('/api/addons/cctv')).json();
    assert.equal(cctvEmpty.cameras.length, 0);
    const cctvScanEmpty = await app.request('/api/addons/cctv/scan', { method: 'POST', body: '{}' });
    assert.equal(cctvScanEmpty.status, 200);
    const staffEmpty = await (await app.request('/api/addons/staff')).json();
    assert.equal(staffEmpty.employees.length, 0);
    const fridgesEmpty = await (await app.request('/api/addons/fridges')).json();
    assert.equal(fridgesEmpty.fridges.length, 0);

    // FK hardening 1: POST /api/inventory/skus on 0-supplier DB auto-creates Default Wholesale Supplier
    const restSkuRes = await app.request('/api/inventory/skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Empty Store Soap 100g',
        category: 'Personal Care',
        base_unit: 'bar',
        selling_price: 40,
        opening_qty: 5,
      }),
    });
    assert.equal(restSkuRes.status, 200);
    const restSkuJson = await restSkuRes.json();
    assert.equal(restSkuJson.ok, true);

    // Wipe back to 0 suppliers and test FK hardening 2: inventory_mcp.create_sku
    await app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '4321' }),
    });
    const mcpCreateSkuRes = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'inventory_mcp',
        tool: 'create_sku',
        args: {
          name: 'MCP Empty Store Biscuit',
          category: 'Bakery',
          base_unit: 'pack',
          selling_price: 25,
          opening_qty: 10,
        },
      }),
    });
    assert.equal(mcpCreateSkuRes.status, 200);
    const mcpCreateSkuJson = await mcpCreateSkuRes.json();
    assert.equal(mcpCreateSkuJson.ok, true);
    assert.equal(mcpCreateSkuJson.data.sku.total_stock, 10);

    // Wipe back to 0 suppliers and test FK hardening 3: POST /api/bill/commit with create_if_missing
    await app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '4321' }),
    });
    const ocrCommitRes = await app.request('/api/bill/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: 99,
        invoice_no: 'EMPTY-OCR-1',
        items: [
          {
            sku_id: 0,
            create_if_missing: true,
            sku_name: 'OCR Empty Store Atta 5kg',
            category: 'Staples',
            base_unit: 'bag',
            selling_price: 240,
            qty: 3,
            unit_cost: 200,
          },
        ],
      }),
    });
    assert.equal(ocrCommitRes.status, 200);
    const ocrCommitJson = await ocrCommitRes.json();
    assert.equal(ocrCommitJson.ok, true);
    assert.equal(ocrCommitJson.batches.length, 1);

    // Wipe with wipeShopProfile: true resets shop_profile to default
    const fullWipeRes = await app.request('/api/admin/database/wipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '4321', wipeShopProfile: true }),
    });
    assert.equal(fullWipeRes.status, 200);
    const afterFullWipeDash = await (await app.request('/api/dashboard')).json();
    assert.equal(afterFullWipeDash.shopProfile.shopName, 'Torus Retail Mart');
    assert.equal(afterFullWipeDash.shopProfile.gstin, '');
  } finally {
    db.close();
  }
});

test('Top-Up mode preserves user-created data while Reset restores clean 30-SKU baseline', async () => {
  const { db, app } = createPinTestHarness('1234');
  try {
    await db.ensureSeeded();

    await app.request('/api/shop-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shopName: 'Sanket Super Bazaar', gstin: '27AABCS1122D1Z3' }),
    });

    // Wipe, then create custom customer + custom SKU (occupies supplier id=1, sku id=1, customer id=1)
    assert.equal(
      (
        await app.request('/api/admin/database/wipe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '1234' }),
        })
      ).status,
      200
    );

    const custRes = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Local Regular Aunty', phone: '+919800012345', credit_limit: 2500 }),
    });
    assert.equal(custRes.status, 200);

    const skuRes = await app.request('/api/inventory/skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Homemade Amla Candy 100g',
        category: 'Snacks',
        base_unit: 'jar',
        selling_price: 90,
        opening_qty: 8,
      }),
    });
    assert.equal(skuRes.status, 200);

    // Top-up adds all 30 showcase SKUs, 10 customers, 6 suppliers, 28 transactions without deleting user records
    const topUpRes = await app.request('/api/admin/database/seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '1234', mode: 'topup' }),
    });
    assert.equal(topUpRes.status, 200);
    const topUpJson = await topUpRes.json();
    assert.equal(topUpJson.counts.skusCount, 31);
    assert.equal(topUpJson.counts.customersCount, 11);
    assert.equal(topUpJson.counts.suppliersCount, 7);
    assert.equal(topUpJson.counts.transactionsCount, 28);

    const dashAfterTopUp = await (await app.request('/api/dashboard')).json();
    assert.equal(dashAfterTopUp.storeState, 'seeded');
    assert.ok(dashAfterTopUp.customers.some((c) => c.name === 'Local Regular Aunty'));
    assert.ok(dashAfterTopUp.skus.some((s) => s.name === 'Homemade Amla Candy 100g'));
    const amulTopUp = dashAfterTopUp.skus.find((s) => s.sku_code === 'MLK-AMUL-500');
    assert.ok(amulTopUp && amulTopUp.batches.length === 2);
    const quinoaTopUp = dashAfterTopUp.skus.find((s) => s.sku_code === 'SPC-QUIN-500');
    assert.ok(quinoaTopUp && quinoaTopUp.is_dead_stock === true);

    // Calling topup again is idempotent
    const secondTopUp = await (
      await app.request('/api/admin/database/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '1234', mode: 'topup' }),
      })
    ).json();
    assert.equal(secondTopUp.counts.skusCount, 31);
    assert.equal(secondTopUp.counts.customersCount, 11);
    assert.equal(secondTopUp.counts.suppliersCount, 7);
    assert.equal(secondTopUp.counts.transactionsCount, 28);

    // Full reset clears custom records, preserves shop_profile, and restores exact 30-SKU baseline
    const fullResetRes = await app.request('/api/admin/database/seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '1234', mode: 'reset' }),
    });
    assert.equal(fullResetRes.status, 200);
    const dashAfterReset = await (await app.request('/api/dashboard')).json();
    assert.equal(dashAfterReset.storeState, 'seeded');
    assert.equal(dashAfterReset.shopProfile.shopName, 'Sanket Super Bazaar');
    assert.equal(dashAfterReset.skus.length, 30);
    assert.equal(dashAfterReset.customers.length, 10);
    assert.equal(dashAfterReset.suppliers.length, 6);
    assert.equal(dashAfterReset.transactions.length, 28);
    assert.ok(!dashAfterReset.customers.some((c) => c.name === 'Local Regular Aunty'));
    assert.ok(!dashAfterReset.skus.some((s) => s.name === 'Homemade Amla Candy 100g'));
    const txDays = new Set(dashAfterReset.transactions.map((t) => String(t.created_at).slice(0, 10)));
    assert.equal(txDays.size, 14);
  } finally {
    db.close();
  }
});

test('Sales/invoicing guards: unknown SKU rejection, FEFO shortfall stock_moves capping, 409 duplicate invoice, and ledger-first invoice payment', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    // 1. Unknown SKU or invalid qty rejected with 400
    for (const badPayload of [
      { customer_name: 'Sharma ji', items: [{ sku_id: 999999, qty: 2 }] },
      { customer_name: 'Sharma ji', items: [{ sku_id: 1, qty: 2 }, { sku_id: 999999, qty: 1 }] },
      { customer_name: 'Sharma ji', items: [{ sku_id: 1, qty: 0 }] },
      { customer_name: 'Sharma ji', items: [{ sku_id: 1, qty: -3 }] },
    ]) {
      const badOrderRes = await app.request('/api/sales/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(badPayload),
      });
      assert.equal(badOrderRes.status, 400);
      const badOrderJson = await badOrderRes.json();
      assert.equal(badOrderJson.error, 'Invalid or unknown SKU in order items.');
    }

    const badDirectInvRes = await app.request('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'Sharma ji', items: [{ sku_id: 999999, qty: 1 }] }),
    });
    assert.equal(badDirectInvRes.status, 400);

    // 2. Confirm order exceeding available stock caps delivery stock_moves to -actual_deducted and reports shortfalls
    const limitedSkuRes = await app.request('/api/inventory/skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Limited Saffron Pack 1g',
        category: 'Staples',
        base_unit: 'pack',
        selling_price: 150,
        opening_qty: 3,
        supplier_id: 1,
      }),
    });
    assert.equal(limitedSkuRes.status, 200);
    const limitedSku = await limitedSkuRes.json();

    const shortOrderRes = await app.request('/api/sales/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Sharma ji',
        items: [{ sku_id: limitedSku.sku_id, qty: 10 }],
      }),
    });
    assert.equal(shortOrderRes.status, 200);
    const shortOrder = await shortOrderRes.json();

    const confirmRes = await app.request(`/api/sales/orders/${shortOrder.id}/confirm`, {
      method: 'POST',
    });
    assert.equal(confirmRes.status, 200);
    const confirmJson = await confirmRes.json();
    assert.equal(confirmJson.ok, true);
    assert.ok(Array.isArray(confirmJson.shortfalls));
    assert.equal(confirmJson.shortfalls.length, 1);
    assert.equal(confirmJson.shortfalls[0].actual_deducted, 3);
    assert.equal(confirmJson.shortfalls[0].shortfall, 7);
    assert.ok(confirmJson.summary.includes('shortfall'));

    const deliveryMove = await db.get(
      "SELECT * FROM stock_moves WHERE reference = ? AND move_type = 'delivery'",
      [shortOrder.order_number]
    );
    assert.ok(deliveryMove);
    assert.equal(Number(deliveryMove.qty_delta), -3);

    // Zero-stock order confirm must not insert a negative delivery stock_move
    const zeroOrderRes = await app.request('/api/sales/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Sharma ji',
        items: [{ sku_id: limitedSku.sku_id, qty: 5 }],
      }),
    });
    const zeroOrder = await zeroOrderRes.json();
    const zeroConfirmRes = await app.request(`/api/sales/orders/${zeroOrder.id}/confirm`, {
      method: 'POST',
    });
    assert.equal(zeroConfirmRes.status, 200);
    const zeroConfirmJson = await zeroConfirmRes.json();
    assert.equal(zeroConfirmJson.shortfalls[0].actual_deducted, 0);
    assert.equal(zeroConfirmJson.shortfalls[0].shortfall, 5);
    const zeroDeliveryMove = await db.get(
      "SELECT * FROM stock_moves WHERE reference = ? AND move_type = 'delivery'",
      [zeroOrder.order_number]
    );
    assert.equal(zeroDeliveryMove, null);

    // 3. Duplicate invoice prevention returns 409 with existing id & invoice_number
    const firstInvRes = await app.request(`/api/sales/orders/${shortOrder.id}/invoice`, {
      method: 'POST',
    });
    assert.equal(firstInvRes.status, 200);
    const firstInvJson = await firstInvRes.json();

    const dupInvRes = await app.request(`/api/sales/orders/${shortOrder.id}/invoice`, {
      method: 'POST',
    });
    assert.equal(dupInvRes.status, 409);
    const dupInvJson = await dupInvRes.json();
    assert.equal(dupInvJson.error, 'An invoice already exists for this sales order.');
    assert.equal(dupInvJson.id, firstInvJson.id);
    assert.equal(dupInvJson.invoice_number, firstInvJson.invoice_number);

    const invCount = await db.get(
      'SELECT COUNT(*) as cnt FROM invoices WHERE sales_order_id = ?',
      [shortOrder.id]
    );
    assert.equal(Number(invCount.cnt), 1);

    // 4. Invoice payment writes billing ledger FIRST so ledger failure keeps invoice unpaid for clean retry
    const origRun = db.run.bind(db);
    let failLedgerOnce = true;
    db.run = async (sql, params = []) => {
      if (failLedgerOnce && sql.includes('INSERT INTO transactions')) {
        failLedgerOnce = false;
        throw new Error('Simulated ledger failure');
      }
      return origRun(sql, params);
    };

    const failedPayRes = await app.request(`/api/invoices/${firstInvJson.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: 'UPI' }),
    });
    assert.ok(failedPayRes.status >= 500);
    const unpaidRow = await db.get('SELECT status, amount_paid FROM invoices WHERE id = ?', [
      firstInvJson.id,
    ]);
    assert.equal(unpaidRow.status, 'posted');
    assert.equal(Number(unpaidRow.amount_paid), 0);

    db.run = origRun;
    const retryPayRes = await app.request(`/api/invoices/${firstInvJson.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_method: 'UPI' }),
    });
    assert.equal(retryPayRes.status, 200);
    const paidRow = await db.get('SELECT status, amount_paid FROM invoices WHERE id = ?', [
      firstInvJson.id,
    ]);
    assert.equal(paidRow.status, 'paid');
    assert.ok(Number(paidRow.amount_paid) > 0);
  } finally {
    db.close();
  }
});

test('Negative inventory adjustment caps stock_moves to actual removed quantity', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    const skuRes = await app.request('/api/inventory/skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Capped Adjust Paneer 200g',
        category: 'Dairy',
        base_unit: 'pack',
        selling_price: 90,
        opening_qty: 5,
        supplier_id: 1,
      }),
    });
    assert.equal(skuRes.status, 200);
    const sku = await skuRes.json();

    const adjRes = await app.request('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku_id: sku.sku_id,
        qty_delta: -12,
        move_type: 'scrap',
        reason: 'Expired stock write-off',
      }),
    });
    assert.equal(adjRes.status, 200);
    const adjJson = await adjRes.json();
    assert.equal(adjJson.applied_delta, -5);
    assert.equal(adjJson.unremoved_remainder, 7);
    assert.ok(adjJson.summary.includes('7'));

    const moveRow = await db.get('SELECT qty_delta FROM stock_moves WHERE reference = ?', [
      adjJson.reference,
    ]);
    assert.ok(moveRow);
    assert.equal(Number(moveRow.qty_delta), -5);

    const batchRow = await db.get(
      'SELECT SUM(qty_remaining) as total FROM inventory_batches WHERE sku_id = ?',
      [sku.sku_id]
    );
    assert.equal(Number(batchRow.total), 0);

    // Further negative adjustment when 0 stock remains records no stock_moves row
    const adjZeroRes = await app.request('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku_id: sku.sku_id,
        qty_delta: -3,
        move_type: 'scrap',
        reason: 'No stock left',
      }),
    });
    assert.equal(adjZeroRes.status, 200);
    const adjZeroJson = await adjZeroRes.json();
    assert.equal(adjZeroJson.applied_delta, 0);
    assert.equal(adjZeroJson.unremoved_remainder, 3);
    const zeroMoveRow = await db.get('SELECT * FROM stock_moves WHERE reference = ?', [
      adjZeroJson.reference,
    ]);
    assert.equal(zeroMoveRow, null);
  } finally {
    db.close();
  }
});

test('Atomic undo_last_transaction blocks double-undo and overpayment undo preserves Khata balance', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    const beforeDash = await (await app.request('/api/dashboard')).json();
    const sharmaBefore = beforeDash.customers.find((c) => c.name === 'Sharma ji').khata_balance;
    const amulBefore = beforeDash.skus.find((s) => s.sku_code === 'MLK-AMUL-500').total_stock;

    // 1. Concurrent & repeated undo on a single Khata sale restores stock & balance exactly once
    const saleRes = await app.request('/api/voice/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Sharma ji ko 2 Amul doodh khate mein likh do' }),
    });
    assert.equal(saleRes.status, 200);
    const saleJson = await saleRes.json();
    const txId = saleJson.transaction.id;

    const [undoA, undoB] = await Promise.all([
      app.request('/api/transactions/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: txId }),
      }),
      app.request('/api/transactions/undo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: txId }),
      }),
    ]);
    assert.equal(undoA.status, 200);
    assert.equal(undoB.status, 200);
    const [jsonA, jsonB] = await Promise.all([undoA.json(), undoB.json()]);
    const undoneFlags = [jsonA.data.undone, jsonB.data.undone].sort();
    assert.deepEqual(undoneFlags, [false, true]);
    const rejectedUndo = jsonA.data.undone ? jsonB : jsonA;
    assert.equal(rejectedUndo.data.reason, 'Transaction was already reverted.');

    const afterUndoDash = await (await app.request('/api/dashboard')).json();
    assert.equal(
      afterUndoDash.customers.find((c) => c.name === 'Sharma ji').khata_balance,
      sharmaBefore
    );
    assert.equal(
      afterUndoDash.skus.find((s) => s.sku_code === 'MLK-AMUL-500').total_stock,
      amulBefore
    );

    // 2. Overpayment Khata undo restores only applied_to_balance, never inflating customer debt
    const custRes = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Overpay Guard Customer',
        phone: '+919800098000',
        opening_balance: 100,
        credit_limit: 2000,
      }),
    });
    assert.equal(custRes.status, 200);
    const custJson = await custRes.json();
    assert.equal(custJson.customer.khata_balance, 100);

    const overpayRes = await app.request('/api/crm/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Overpay Guard Customer',
        amount: 250,
        payment_method: 'Cash',
      }),
    });
    assert.equal(overpayRes.status, 200);
    const overpayJson = await overpayRes.json();
    assert.equal(overpayJson.data.new_balance, 0);
    assert.equal(overpayJson.data.applied_to_balance, 100);

    // Dashboard & list_recent_transactions must still yield Array for confidence_flags
    const dashWithOverpay = await (await app.request('/api/dashboard')).json();
    const overpayTx = dashWithOverpay.transactions.find(
      (t) => t.id === overpayJson.data.transaction_id
    );
    assert.ok(overpayTx);
    assert.ok(Array.isArray(overpayTx.confidence_flags));

    const recentMcpRes = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'billing_khata_mcp',
        tool: 'list_recent_transactions',
        args: { limit: 5 },
      }),
    });
    assert.equal(recentMcpRes.status, 200);
    const recentMcpJson = await recentMcpRes.json();
    const mcpOverpayTx = recentMcpJson.data.transactions.find(
      (t) => t.id === overpayJson.data.transaction_id
    );
    assert.ok(mcpOverpayTx && Array.isArray(mcpOverpayTx.confidence_flags));

    const undoOverpayRes = await app.request('/api/transactions/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactionId: overpayJson.data.transaction_id }),
    });
    assert.equal(undoOverpayRes.status, 200);
    assert.equal((await undoOverpayRes.json()).data.undone, true);

    const afterOverpayUndo = await (await app.request('/api/dashboard')).json();
    const restoredCust = afterOverpayUndo.customers.find(
      (c) => c.name === 'Overpay Guard Customer'
    );
    assert.equal(restoredCust.khata_balance, 100);
  } finally {
    db.close();
  }
});

test('D1Adapter.ensureSeeded creates addon tables on an already-seeded database', async () => {
  clearD1SchemaCache();
  const rawDb = new DatabaseSync(':memory:');
  rawDb.exec('PRAGMA foreign_keys = ON;');
  rawDb.exec(`
    CREATE TABLE skus (
      id INTEGER PRIMARY KEY,
      sku_code TEXT,
      name TEXT,
      gst_rate REAL NOT NULL DEFAULT 5,
      hsn_code TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE khata_customers (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE crm_deals (id INTEGER PRIMARY KEY);
    CREATE TABLE transactions (id INTEGER PRIMARY KEY);
    INSERT INTO skus (id, sku_code, name) VALUES
      (1, 'MLK-AMUL-500', 'Amul Taaza Toned Milk 500ml'),
      (6, 'ATT-AASH-5KG', 'Aashirvaad Shudh Chakki Atta 5kg'),
      (12, 'NOD-MAG-70G', 'Maggi 2-Minute Masala Noodles 70g'),
      (13, 'BIS-PARL-100', 'Parle-G Gold Biscuits 100g');
    INSERT INTO crm_deals (id) VALUES (1);
  `);

  function makeStmt(sql, params = []) {
    return {
      bind(...values) {
        return makeStmt(sql, values);
      },
      async all() {
        return { results: rawDb.prepare(sql).all(...params) };
      },
      async first() {
        return rawDb.prepare(sql).get(...params) ?? null;
      },
      async run() {
        const res = rawDb.prepare(sql).run(...params);
        return { meta: { changes: Number(res.changes ?? 0), last_row_id: Number(res.lastInsertRowid ?? 0) } };
      },
    };
  }

  const mockD1 = {
    prepare(query) {
      return makeStmt(query);
    },
    async batch(statements) {
      const out = [];
      for (const statement of statements) out.push(await statement.run());
      return out;
    },
  };

  try {
    const adapter = new D1Adapter(mockD1);
    await adapter.ensureSeeded();
    const snapshot = await loadCctvSnapshot(adapter);
    assert.equal(snapshot.cameras.length, 3);
    assert.ok(snapshot.zones.length >= 4);
    assert.ok(snapshot.openAlertCount >= 1);
    const staff = await loadStaff(adapter);
    assert.ok(staff.employees.length >= 3);
    const fridges = await loadFridges(adapter);
    assert.equal(fridges.length, 3);
  } finally {
    rawDb.close();
  }
});

test('D1Adapter.ensureUpgrades rethrows unexpected DB errors instead of caching d1SchemaVerified', async () => {
  const rawDb = new DatabaseSync(':memory:');
  rawDb.exec('PRAGMA foreign_keys = ON;');
  let failAlter = true;
  let alterCalls = 0;

  function makeStmt(sql, params = []) {
    return {
      bind(...values) {
        return makeStmt(sql, values);
      },
      async all() {
        return { results: rawDb.prepare(sql).all(...params) };
      },
      async first() {
        return rawDb.prepare(sql).get(...params) ?? null;
      },
      async run() {
        if (sql.startsWith('ALTER TABLE')) {
          alterCalls++;
          if (failAlter) {
            throw new Error('D1_ERROR: network unavailable');
          }
        }
        const res = rawDb.prepare(sql).run(...params);
        return { meta: { changes: Number(res.changes ?? 0), last_row_id: Number(res.lastInsertRowid ?? 0) } };
      },
    };
  }

  const mockD1 = {
    prepare(query) {
      return makeStmt(query);
    },
    async batch(statements) {
      const out = [];
      for (const s of statements) out.push(await s.run());
      return out;
    },
    async exec(query) {
      rawDb.exec(query);
    },
  };

  try {
    const adapter1 = new D1Adapter(mockD1);
    await assert.rejects(() => adapter1.resetDemoData(), /D1_ERROR: network unavailable/);

    // Subsequent call on a fresh D1Adapter instance must still run upgrades (d1SchemaVerified stayed false)
    failAlter = false;
    alterCalls = 0;
    const adapter2 = new D1Adapter(mockD1);
    await adapter2.resetDemoData();
    assert.equal(alterCalls, 14);
    assert.equal(Number((await adapter2.get('SELECT COUNT(*) as cnt FROM skus')).cnt), 30);
  } finally {
    rawDb.close();
  }
});

test('Live Bill OCR returns 502 when configured AI keys fail, while preserving sampleId & Zero-Key Demo Mode', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();
  const origFetch = globalThis.fetch;

  try {
    globalThis.fetch = async () => new Response('upstream error', { status: 503 });

    // Both Sarvam and Gemini keys configured and failing -> HTTP 502 (no silent sample fallback)
    const liveFailBoth = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sarvam-key': 'sarvam-fail-key',
        'x-gemini-key': 'gemini-fail-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
        filename: 'broken-bill.jpg',
      }),
    });
    assert.equal(liveFailBoth.status, 502);
    const errBoth = await liveFailBoth.json();
    assert.equal(
      errBoth.error,
      'Live Vision OCR failed to read this image. Please retake a clearer photo or try again.'
    );

    // Single Gemini key failing -> HTTP 502
    const liveFailGemini = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'gemini-fail-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
      }),
    });
    assert.equal(liveFailGemini.status, 502);

    // Explicit sampleId still works even when keys are configured
    const sampleRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gemini-key': 'gemini-fail-key',
      },
      body: JSON.stringify({ sampleId: 'sample-bill-1' }),
    });
    assert.equal(sampleRes.status, 200);
    const sampleJson = await sampleRes.json();
    assert.equal(sampleJson.parsed.bill_id, 'sample-bill-1');

    // Zero-Key Demo Mode (0 Sarvam keys and 0 Gemini keys) returns sample demo bill cleanly
    const zeroKeyRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
        filename: 'demo-upload.jpg',
      }),
    });
    assert.equal(zeroKeyRes.status, 200);
    const zeroKeyJson = await zeroKeyRes.json();
    assert.equal(zeroKeyJson.parsed.source_mode, 'zero_key_demo');
    assert.ok(zeroKeyJson.parsed.items.length >= 4);
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});

test('Concurrent deduct_stock_fefo and negative adjust never oversell or leave negative stock', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    // 1. Create a SKU with exactly 5 units in a single batch
    const skuRes = await app.request('/api/inventory/skus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Race Guard Butter 100g',
        category: 'Dairy',
        base_unit: 'pack',
        selling_price: 60,
        opening_qty: 5,
        supplier_id: 1,
      }),
    });
    assert.equal(skuRes.status, 200);
    const sku = await skuRes.json();

    // Launch 4 concurrent deduct_stock_fefo calls each asking for 3 units (12 requested vs 5 available)
    const concurrentDeducts = await Promise.all(
      Array.from({ length: 4 }, () =>
        app.request('/api/system/invoke-mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            server: 'inventory_mcp',
            tool: 'deduct_stock_fefo',
            args: { sku_id: sku.sku_id, quantity: 3 },
          }),
        })
      )
    );
    for (const res of concurrentDeducts) {
      assert.equal(res.status, 200);
    }
    const deductPayloads = await Promise.all(concurrentDeducts.map((r) => r.json()));
    const totalDeducted = deductPayloads.reduce(
      (sum, p) => sum + Number(p.data.actual_deducted),
      0
    );
    assert.equal(totalDeducted, 5, 'Total deducted across concurrent callers must equal available stock');

    const batchesAfterDeduct = await db.all(
      'SELECT qty_remaining FROM inventory_batches WHERE sku_id = ?',
      [sku.sku_id]
    );
    for (const b of batchesAfterDeduct) {
      assert.ok(Number(b.qty_remaining) >= 0, 'Batch qty_remaining must never be negative');
    }
    const remainingTotal = batchesAfterDeduct.reduce((s, b) => s + Number(b.qty_remaining), 0);
    assert.equal(remainingTotal, 0);

    // 2. Concurrent negative /api/inventory/adjust calls racing for 4 units
    const addRes = await app.request('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sku_id: sku.sku_id,
        qty_delta: 4,
        move_type: 'receipt',
        reason: 'Restock for concurrency test',
      }),
    });
    assert.equal(addRes.status, 200);

    const concurrentAdjusts = await Promise.all(
      Array.from({ length: 3 }, () =>
        app.request('/api/inventory/adjust', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sku_id: sku.sku_id,
            qty_delta: -3,
            move_type: 'scrap',
            reason: 'Concurrent scrap race',
          }),
        })
      )
    );
    for (const res of concurrentAdjusts) {
      assert.equal(res.status, 200);
    }
    const adjustPayloads = await Promise.all(concurrentAdjusts.map((r) => r.json()));
    const totalRemoved = adjustPayloads.reduce(
      (sum, p) => sum + Math.abs(Number(p.applied_delta)),
      0
    );
    assert.equal(totalRemoved, 4, 'Concurrent negative adjustments must not exceed available stock');

    const batchesAfterAdjust = await db.all(
      'SELECT qty_remaining FROM inventory_batches WHERE sku_id = ?',
      [sku.sku_id]
    );
    for (const b of batchesAfterAdjust) {
      assert.ok(Number(b.qty_remaining) >= 0);
    }
    assert.equal(
      batchesAfterAdjust.reduce((s, b) => s + Number(b.qty_remaining), 0),
      0
    );
  } finally {
    db.close();
  }
});

test('SqliteAdapter.runInTransaction rolls back on error, supports nested savepoints, and batch() is atomic', async () => {
  const db = new SqliteAdapter(':memory:');
  await db.ensureSeeded();

  try {
    const beforeCount = Number((await db.get('SELECT COUNT(*) as cnt FROM khata_customers')).cnt);

    // 1. Error inside runInTransaction rolls back all preceding writes
    await assert.rejects(
      () =>
        db.runInTransaction(async () => {
          await db.run(
            `INSERT INTO khata_customers (name, aliases, phone, address, khata_balance, credit_limit)
             VALUES ('Tx Rollback Ghost', '["ghost"]', '+910000000001', 'Nowhere', 500, 1000)`
          );
          throw new Error('Boom mid-transaction');
        }),
      /Boom mid-transaction/
    );
    const afterRollbackCount = Number(
      (await db.get('SELECT COUNT(*) as cnt FROM khata_customers')).cnt
    );
    assert.equal(afterRollbackCount, beforeCount);

    // 2. Nested runInTransaction uses savepoints cleanly without "cannot start a transaction within a transaction"
    await db.runInTransaction(async () => {
      await db.run(
        `INSERT INTO khata_customers (name, aliases, phone, address, khata_balance, credit_limit)
         VALUES ('Outer Survivor', '["outer"]', '+910000000002', 'Lane 1', 100, 2000)`
      );
      await assert.rejects(
        () =>
          db.runInTransaction(async () => {
            await db.run(
              `INSERT INTO khata_customers (name, aliases, phone, address, khata_balance, credit_limit)
               VALUES ('Inner Rolled Back', '["inner"]', '+910000000003', 'Lane 2', 200, 2000)`
            );
            throw new Error('Inner savepoint failure');
          }),
        /Inner savepoint failure/
      );
    });
    const outerRow = await db.get('SELECT * FROM khata_customers WHERE name = ?', ['Outer Survivor']);
    const innerRow = await db.get('SELECT * FROM khata_customers WHERE name = ?', ['Inner Rolled Back']);
    assert.ok(outerRow, 'Outer transaction row must commit');
    assert.equal(innerRow, null, 'Inner failed savepoint row must roll back');

    // 3. SqliteAdapter.batch executes atomically and rolls back all statements on failure
    const batchResults = await db.batch([
      {
        sql: `INSERT INTO khata_customers (name, aliases, phone, address, khata_balance, credit_limit)
              VALUES (?, '["b1"]', '+910000000004', 'Lane 3', 50, 1000)`,
        params: ['Batch Customer 1'],
      },
      {
        sql: 'UPDATE khata_customers SET khata_balance = khata_balance + ? WHERE name = ?',
        params: [25, 'Batch Customer 1'],
      },
    ]);
    assert.equal(batchResults.length, 2);
    assert.equal(batchResults[0].changes, 1);
    assert.equal(batchResults[1].changes, 1);
    const batchCust = await db.get('SELECT khata_balance FROM khata_customers WHERE name = ?', [
      'Batch Customer 1',
    ]);
    assert.equal(Number(batchCust.khata_balance), 75);

    await assert.rejects(() =>
      db.batch([
        {
          sql: 'UPDATE khata_customers SET khata_balance = 999 WHERE name = ?',
          params: ['Batch Customer 1'],
        },
        {
          sql: 'INSERT INTO non_existent_table_xyz (a) VALUES (?)',
          params: [1],
        },
      ])
    );
    const batchCustAfterFail = await db.get(
      'SELECT khata_balance FROM khata_customers WHERE name = ?',
      ['Batch Customer 1']
    );
    assert.equal(Number(batchCustAfterFail.khata_balance), 75);
  } finally {
    db.close();
  }
});

test('D1Adapter.batch executes statements atomically via D1 binding batch() and runInTransaction delegates cleanly', async () => {
  const rawDb = new DatabaseSync(':memory:');
  rawDb.exec('CREATE TABLE ledger_probe (id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT, amount REAL);');

  let batchCallCount = 0;
  let lastBatchLength = 0;

  function makeStmt(sql, params = []) {
    return {
      bind(...values) {
        return makeStmt(sql, values);
      },
      async all() {
        return { results: rawDb.prepare(sql).all(...params) };
      },
      async first() {
        return rawDb.prepare(sql).get(...params) ?? null;
      },
      async run() {
        const res = rawDb.prepare(sql).run(...params);
        return {
          meta: {
            changes: Number(res.changes ?? 0),
            last_row_id: Number(res.lastInsertRowid ?? 0),
          },
        };
      },
    };
  }

  const fakeD1 = {
    prepare(query) {
      return makeStmt(query);
    },
    async batch(statements) {
      batchCallCount++;
      lastBatchLength = statements.length;
      rawDb.exec('BEGIN IMMEDIATE');
      try {
        const out = [];
        for (const s of statements) {
          out.push(await s.run());
        }
        rawDb.exec('COMMIT');
        return out;
      } catch (err) {
        rawDb.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(query) {
      rawDb.exec(query);
    },
  };

  try {
    const d1Adapter = new D1Adapter(fakeD1);
    const results = await d1Adapter.batch([
      { sql: 'INSERT INTO ledger_probe (label, amount) VALUES (?, ?)', params: ['credit', 120] },
      { sql: 'INSERT INTO ledger_probe (label, amount) VALUES (?, ?)', params: ['payment', -40] },
    ]);

    assert.equal(batchCallCount, 1, 'D1Adapter.batch must invoke d1.batch() once');
    assert.equal(lastBatchLength, 2);
    assert.equal(results.length, 2);
    assert.equal(results[0].changes, 1);
    assert.equal(results[0].lastInsertRowid, 1);
    assert.equal(results[1].changes, 1);
    assert.equal(results[1].lastInsertRowid, 2);

    // Failed statement inside D1 batch rolls back the entire batch
    await assert.rejects(() =>
      d1Adapter.batch([
        { sql: 'INSERT INTO ledger_probe (label, amount) VALUES (?, ?)', params: ['orphan', 999] },
        { sql: 'INSERT INTO missing_table (x) VALUES (?)', params: [1] },
      ])
    );
    const rows = await d1Adapter.all('SELECT * FROM ledger_probe ORDER BY id ASC');
    assert.equal(rows.length, 2);

    // runInTransaction on D1 executes callback directly without issuing SQL BEGIN
    const sum = await d1Adapter.runInTransaction(async () => {
      const row = await d1Adapter.get('SELECT SUM(amount) as total FROM ledger_probe');
      return Number(row.total);
    });
    assert.equal(sum, 80);
  } finally {
    rawDb.close();
  }
});

test('Multi-step create_bill_entry, record_khata_payment, and undo_last_transaction stay atomic on mid-step failures', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    const custRes = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Atomicity Check Customer',
        phone: '+919811122233',
        opening_balance: 200,
        credit_limit: 5000,
      }),
    });
    assert.equal(custRes.status, 200);
    const customer = (await custRes.json()).customer;

    const origRun = db.run.bind(db);

    // 1. Failure during create_bill_entry's INSERT INTO transactions must roll back Khata balance update
    let failBillInsert = true;
    db.run = async (sql, params = []) => {
      if (failBillInsert && sql.includes('INSERT INTO transactions')) {
        failBillInsert = false;
        throw new Error('Injected bill insert failure');
      }
      return origRun(sql, params);
    };

    const failedBillRes = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'billing_khata_mcp',
        tool: 'create_bill_entry',
        args: {
          tx_type: 'sale_khata',
          customer_id: customer.id,
          summary: 'Atomic Khata sale test',
          items: [],
          override_total: 150,
        },
      }),
    });
    assert.ok(failedBillRes.status >= 400);
    db.run = origRun;

    const balAfterFailedBill = Number(
      (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
        .khata_balance
    );
    assert.equal(balAfterFailedBill, 200, 'Khata balance must roll back when bill insert fails');

    // Retry create_bill_entry cleanly -> balance becomes 350
    const okBillRes = await app.request('/api/system/invoke-mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        server: 'billing_khata_mcp',
        tool: 'create_bill_entry',
        args: {
          tx_type: 'sale_khata',
          customer_id: customer.id,
          summary: 'Atomic Khata sale test',
          items: [],
          override_total: 150,
        },
      }),
    });
    assert.equal(okBillRes.status, 200);
    const okBillJson = await okBillRes.json();
    const saleTxId = okBillJson.data.transaction.id;
    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      350
    );

    // 2. Failure during record_khata_payment's INSERT INTO transactions must roll back Khata deduction
    let failPayInsert = true;
    db.run = async (sql, params = []) => {
      if (failPayInsert && sql.includes('INSERT INTO transactions')) {
        failPayInsert = false;
        throw new Error('Injected payment insert failure');
      }
      return origRun(sql, params);
    };

    const failedPayRes = await app.request('/api/crm/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Atomicity Check Customer',
        amount: 100,
        payment_method: 'UPI',
      }),
    });
    assert.ok(failedPayRes.status >= 400);
    db.run = origRun;

    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      350,
      'Khata balance must roll back when payment transaction insert fails'
    );

    // Retry payment -> balance becomes 250
    const okPayRes = await app.request('/api/crm/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Atomicity Check Customer',
        amount: 100,
        payment_method: 'UPI',
      }),
    });
    assert.equal(okPayRes.status, 200);
    const payTxId = (await okPayRes.json()).data.transaction_id;
    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      250
    );

    // 3. Failure during undo_last_transaction's Khata revert must roll back undone=1 so retry succeeds
    let failUndoKhata = true;
    db.run = async (sql, params = []) => {
      if (failUndoKhata && sql.includes('UPDATE khata_customers SET khata_balance')) {
        failUndoKhata = false;
        throw new Error('Injected undo Khata failure');
      }
      return origRun(sql, params);
    };

    const failedUndoRes = await app.request('/api/transactions/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactionId: payTxId }),
    });
    assert.ok(failedUndoRes.status >= 400);
    db.run = origRun;

    const txStillActive = await db.get('SELECT undone FROM transactions WHERE id = ?', [payTxId]);
    assert.equal(Number(txStillActive.undone), 0, 'undone=1 must roll back on mid-undo failure');
    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      250
    );

    // Retry undo of payment and then undo of sale -> balance returns cleanly to 200
    const retryUndoPay = await app.request('/api/transactions/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactionId: payTxId }),
    });
    assert.equal(retryUndoPay.status, 200);
    assert.equal((await retryUndoPay.json()).data.undone, true);
    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      350
    );

    const undoSale = await app.request('/api/transactions/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transactionId: saleTxId }),
    });
    assert.equal(undoSale.status, 200);
    assert.equal((await undoSale.json()).data.undone, true);
    assert.equal(
      Number(
        (await db.get('SELECT khata_balance FROM khata_customers WHERE id = ?', [customer.id]))
          .khata_balance
      ),
      200
    );
  } finally {
    db.close();
  }
});

test('Structured customer phone validation and DB normalization (Issue #4)', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    // 1. Seeded customers have split phone_country_code and 10-digit phone_number
    const dashRes = await app.request('/api/dashboard');
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.customers.length >= 10);
    for (const c of dash.customers) {
      assert.equal(c.phone_country_code, '+91');
      assert.match(c.phone_number, /^\d{10}$/);
      assert.equal(c.phone, `${c.phone_country_code}${c.phone_number}`);
    }

    // 2. Reject invalid phone numbers on create & update
    const badCreate = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Phone User',
        phone_country_code: '+91',
        phone_number: '98765abc12',
      }),
    });
    assert.equal(badCreate.status, 400);

    const shortCreate = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Short Phone User',
        phone_country_code: '+91',
        phone_number: '98765432',
      }),
    });
    assert.equal(shortCreate.status, 400);

    const badCodeCreate = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Code User',
        phone_country_code: '91',
        phone_number: '9876543210',
      }),
    });
    assert.equal(badCodeCreate.status, 400);

    // 3. Accept valid structured phone with another country code (+1)
    const okCreate = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'US Buyer',
        phone_country_code: '+1',
        phone_number: '4155550199',
        email: 'us.buyer@example.com',
      }),
    });
    assert.equal(okCreate.status, 200);
    const created = (await okCreate.json()).customer;
    assert.equal(created.phone_country_code, '+1');
    assert.equal(created.phone_number, '4155550199');
    assert.equal(created.phone, '+14155550199');

    // 4. Reject invalid update and accept valid update
    const badPatch = await app.request(`/api/crm/customers/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone_country_code: '+91',
        phone_number: '123',
      }),
    });
    assert.equal(badPatch.status, 400);

    const okPatch = await app.request(`/api/crm/customers/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone_country_code: '+44',
        phone_number: '7911123456',
      }),
    });
    assert.equal(okPatch.status, 200);
    const updated = (await okPatch.json()).customer;
    assert.equal(updated.phone_country_code, '+44');
    assert.equal(updated.phone_number, '7911123456');
    assert.equal(updated.phone, '+447911123456');

    // 5. Legacy unsplit DB record normalization on upgrade
    await db.run(
      `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit)
       VALUES ('Legacy Phone Customer', '[]', '09870098765', '+91', '', '', 'Old Road', '', 0, 3000)`
    );
    await db.ensureSeeded();
    const legacyRow = await db.get(
      "SELECT phone, phone_country_code, phone_number FROM khata_customers WHERE name = 'Legacy Phone Customer'"
    );
    assert.equal(legacyRow.phone_country_code, '+91');
    assert.equal(legacyRow.phone_number, '9870098765');
    assert.equal(legacyRow.phone, '+919870098765');
  } finally {
    db.close();
  }
});

test('Send invoice, sales order, and sales record to customer email (Issue #3)', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    // 1. Send seeded invoice (Sharma ji has ramesh.sharma@mail.in)
    const invRow = await db.get("SELECT id FROM invoices WHERE invoice_number = 'INV-2026-002'");
    assert.ok(invRow);
    const invEmailRes = await app.request(`/api/invoices/${invRow.id}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(invEmailRes.status, 200);
    const invPayload = await invEmailRes.json();
    assert.equal(invPayload.ok, true);
    assert.equal(invPayload.recipient_email, 'ramesh.sharma@mail.in');
    assert.match(invPayload.mailto_url, /^mailto:ramesh\.sharma%40mail\.in/);

    // 2. Send seeded sales order
    const soRow = await db.get("SELECT id FROM sales_orders WHERE order_number = 'SO-2026-002'");
    assert.ok(soRow);
    const soEmailRes = await app.request(`/api/sales/orders/${soRow.id}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(soEmailRes.status, 200);
    const soPayload = await soEmailRes.json();
    assert.equal(soEmailRes.status, 200);
    assert.equal(soPayload.ok, true);
    assert.equal(soPayload.recipient_email, 'ramesh.sharma@mail.in');

    // 3. Send customer transaction/sales record
    const txRow = await db.get(
      "SELECT id FROM transactions WHERE customer_id = 1 AND tx_type = 'sale_khata' LIMIT 1"
    );
    assert.ok(txRow);
    const txEmailRes = await app.request(`/api/transactions/${txRow.id}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(txEmailRes.status, 200);
    const txPayload = await txEmailRes.json();
    assert.equal(txPayload.ok, true);
    assert.equal(txPayload.recipient_email, 'ramesh.sharma@mail.in');

    const logs = await db.all('SELECT * FROM email_logs');
    assert.equal(logs.length, 3);

    // 4. Customer without email returns 400 gracefully
    const noEmailCustRes = await app.request('/api/crm/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'No Email Customer',
        phone_country_code: '+91',
        phone_number: '9812345678',
      }),
    });
    assert.equal(noEmailCustRes.status, 200);
    const noEmailCust = (await noEmailCustRes.json()).customer;

    const noEmailInvRes = await app.request('/api/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_id: noEmailCust.id,
        customer_name: noEmailCust.name,
        items: [{ sku_id: 1, qty: 1 }],
      }),
    });
    assert.equal(noEmailInvRes.status, 200);
    const noEmailInv = await noEmailInvRes.json();

    const failSendRes = await app.request(`/api/invoices/${noEmailInv.id}/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(failSendRes.status, 400);
    const failJson = await failSendRes.json();
    assert.match(failJson.error, /email address/i);
  } finally {
    db.close();
  }
});

test('Issue #15: auto-archives customers inactive >3 months with zero debt while keeping indebted customers active', async () => {
  const { db, app } = createTestHarness();
  try {
    await db.ensureSeeded();
    const fiveMonthsAgo = new Date(Date.now() - 150 * 86400000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);
    const recentDate = new Date(Date.now() - 10 * 86400000)
      .toISOString()
      .replace('T', ' ')
      .slice(0, 19);

    const idleZeroRes = await db.run(
      `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at)
       VALUES (?, '[]', ?, '+91', '9811111111', '', 'Old Lane', '', 0, 3000, ?)`,
      ['Dormant Zero Customer', '+919811111111', fiveMonthsAgo]
    );
    const idleDebtRes = await db.run(
      `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at)
       VALUES (?, '[]', ?, '+91', '9822222222', '', 'Debt Lane', '', 450, 3000, ?)`,
      ['Dormant Debt Customer', '+919822222222', fiveMonthsAgo]
    );
    const recentZeroRes = await db.run(
      `INSERT INTO khata_customers (name, aliases, phone, phone_country_code, phone_number, email, address, gstin, khata_balance, credit_limit, last_transaction_at)
       VALUES (?, '[]', ?, '+91', '9833333333', '', 'Active Lane', '', 0, 3000, ?)`,
      ['Recent Zero Customer', '+919833333333', recentDate]
    );

    const dashRes = await app.request('/api/dashboard');
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();

    const idleZero = dash.customers.find((c) => c.id === idleZeroRes.lastInsertRowid);
    const idleDebt = dash.customers.find((c) => c.id === idleDebtRes.lastInsertRowid);
    const recentZero = dash.customers.find((c) => c.id === recentZeroRes.lastInsertRowid);

    assert.equal(idleZero.archived, true);
    assert.ok(idleZero.archived_at);
    assert.equal(idleDebt.archived, false);
    assert.equal(recentZero.archived, false);

    // Indebted customer cannot be manually archived either
    const failArchiveRes = await app.request(`/api/crm/customers/${idleDebtRes.lastInsertRowid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: true }),
    });
    assert.equal(failArchiveRes.status, 400);

    // Unarchiving exempts customer from re-archiving on next dashboard reload
    const unarchiveRes = await app.request(`/api/crm/customers/${idleZeroRes.lastInsertRowid}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: false }),
    });
    assert.equal(unarchiveRes.status, 200);

    const dash2Res = await app.request('/api/dashboard');
    assert.equal(dash2Res.status, 200);
    const dash2 = await dash2Res.json();
    const restored = dash2.customers.find((c) => c.id === idleZeroRes.lastInsertRowid);
    assert.equal(restored.archived, false);
  } finally {
    db.close();
  }
});

test('Issue #16: supplier optional email, manual restock order endpoint, and full individual SKU edit', async () => {
  const { db, app } = createTestHarness();
  try {
    await db.ensureSeeded();

    // 1. Invalid email rejected on create supplier
    const badSupRes = await app.request('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad Email Supply',
        email: 'not-an-email',
      }),
    });
    assert.equal(badSupRes.status, 400);

    // 2. Valid optional email saved and updated cleanly
    const goodSupRes = await app.request('/api/suppliers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Fresh Harvest Supply',
        contact_name: 'Kiran Rao',
        whatsapp_phone: '+91 98100 55555',
        email: 'orders@freshharvest.in',
        category: 'Dairy & Bakery',
        lead_time_days: 2,
      }),
    });
    assert.equal(goodSupRes.status, 200);
    const createdSup = (await goodSupRes.json()).supplier;
    assert.equal(createdSup.email, 'orders@freshharvest.in');

    const patchSupRes = await app.request(`/api/suppliers/${createdSup.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'dispatch@freshharvest.in',
        lead_time_days: 3,
      }),
    });
    assert.equal(patchSupRes.status, 200);
    const patchedSup = (await patchSupRes.json()).supplier;
    assert.equal(patchedSup.email, 'dispatch@freshharvest.in');
    assert.equal(patchedSup.lead_time_days, 3);

    // 3. Manual restock order alongside automatic regenerate orders
    const manualOrderRes = await app.request('/api/restock/manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: createdSup.id,
        items: [{ sku_id: 1, order_qty: 12 }],
        notes: 'Deliver before 7 AM',
        shop_name: 'Torus Mart',
      }),
    });
    assert.equal(manualOrderRes.status, 200);
    const manualPayload = await manualOrderRes.json();
    assert.equal(manualPayload.ok, true);
    assert.equal(manualPayload.group.supplier_id, createdSup.id);
    assert.equal(manualPayload.group.supplier_email, 'dispatch@freshharvest.in');
    assert.equal(manualPayload.group.is_manual, true);
    assert.equal(manualPayload.group.items.length, 1);
    assert.equal(manualPayload.group.items[0].order_qty, 12);
    assert.match(manualPayload.group.whatsapp_message, /Deliver before 7 AM/);

    // 4. Full individual SKU edit including name, category, pricing, reorder point & supplier
    const editSkuRes = await app.request('/api/inventory/skus/1', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Amul Taaza Toned Milk 500ml Pack',
        category: 'Fresh Milk & Paneer',
        base_unit: 'pouch',
        selling_price: 29,
        cost_price: 25,
        reorder_point: 8,
        supplier_id: createdSup.id,
      }),
    });
    assert.equal(editSkuRes.status, 200);
    const editSkuPayload = await editSkuRes.json();
    assert.equal(editSkuPayload.sku.name, 'Amul Taaza Toned Milk 500ml Pack');
    assert.equal(Number(editSkuPayload.sku.selling_price), 29);
    assert.equal(Number(editSkuPayload.sku.cost_price), 25);
    assert.equal(Number(editSkuPayload.sku.reorder_point), 8);
    assert.equal(Number(editSkuPayload.sku.supplier_id), createdSup.id);
  } finally {
    db.close();
  }
});
