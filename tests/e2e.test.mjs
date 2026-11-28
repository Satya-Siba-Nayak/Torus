import assert from 'node:assert/strict';
import test from 'node:test';
import { SqliteAdapter } from '../packages/db/dist/sqlite.js';
import { createApp } from '../apps/api/dist/app.js';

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

  // 1. Verify 20 seeded SKUs, multi-batch perishables, dead stock, and Khata customers
  const dashRes = await app.request('/api/dashboard');
  assert.equal(dashRes.status, 200);
  const dash = await dashRes.json();
  assert.equal(dash.skus.length, 20);
  assert.equal(dash.ai.mode, 'zero_key_demo');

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

  // 9. One-click Reset Demo Data
  const resetRes = await app.request('/api/demo/reset', { method: 'POST', body: '{}' });
  assert.equal(resetRes.status, 200);

  db.close();
});
