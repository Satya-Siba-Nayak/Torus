import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeProductNameSimilarity,
  matchProductAgainstCatalog,
  SKU_AUTO_MATCH_THRESHOLD,
} from '../packages/shared/dist/index.js';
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

test('Issue #7: /api/health & /api/bill/ocr surface Sarvam OCR default and Gemini Vision fallback telemetry', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  // 1. /api/health reports Sarvam as default OCR and Gemini Vision as fallback
  const healthBoth = await (
    await app.request('/api/health', {
      headers: {
        'x-sarvam-key': 'sarvam-live-key',
        'x-gemini-key': 'gemini-backup-key',
      },
    })
  ).json();
  assert.equal(healthBoth.ocr.defaultProvider, 'sarvam_ocr');
  assert.equal(healthBoth.ocr.fallbackProvider, 'gemini_vision');
  assert.equal(healthBoth.ocr.activeProvider, 'sarvam_ocr');
  assert.equal(healthBoth.ocr.sarvamConfigured, true);
  assert.equal(healthBoth.ocr.geminiConfigured, true);

  const healthGeminiOnly = await (
    await app.request('/api/health', {
      headers: { 'x-gemini-key': 'gemini-only-key' },
    })
  ).json();
  assert.equal(healthGeminiOnly.ocr.defaultProvider, 'sarvam_ocr');
  assert.equal(healthGeminiOnly.ocr.activeProvider, 'gemini_vision');

  const origFetch = globalThis.fetch;
  try {
    // 2. When Sarvam succeeds, ocrMeta reports sarvam_ocr with fallbackUsed: false
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('https://api.sarvam.ai/doc-ai/v1/job/parse')) {
        return new Response(
          JSON.stringify({
            markdown: 'Amul Taaza Toned Milk 500ml | 6 pouches @ ₹25 | EXP: 2027-02-01',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected fallback call when Sarvam succeeded: ${url}`);
    };

    const sarvamRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sarvam-key': 'sarvam-ok-key',
        'x-gemini-key': 'gemini-unused-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
      }),
    });
    assert.equal(sarvamRes.status, 200);
    const sarvamJson = await sarvamRes.json();
    assert.equal(sarvamJson.parsed.ocr_provider_used, 'sarvam_ocr');
    assert.equal(sarvamJson.parsed.ocr_fallback_used, false);
    assert.equal(sarvamJson.ocrMeta.providerUsed, 'sarvam_ocr');
    assert.equal(sarvamJson.ocrMeta.fallbackUsed, false);
    assert.ok(sarvamJson.trace.resultSummary.includes('OCR: sarvam_ocr'));

    // 3. When Sarvam fails (503), automatically falls back to Gemini Vision & surfaces fallback telemetry
    globalThis.fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('api.sarvam.ai')) {
        return new Response('sarvam down', { status: 503 });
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
                        document_type: 'supplier_bill',
                        raw_text: 'Amul Taza Toned Milk 500ml 8 pouches @ 25',
                        supplier_name: 'Mahavir Dairy',
                        invoice_no: 'FB-900',
                        invoice_date: '2026-11-29',
                        items: [
                          {
                            raw_text: 'Amul Taza Toned Milk 500ml',
                            matched_sku_id: null,
                            new_product_name: 'Amul Taza Toned Milk 500ml',
                            qty: 8,
                            unit: 'pouch',
                            unit_cost: 25,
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

    const fbRes = await app.request('/api/bill/ocr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sarvam-key': 'sarvam-down-key',
        'x-gemini-key': 'gemini-live-key',
      },
      body: JSON.stringify({
        imageBase64: 'ZmFrZS1pbWFnZQ==',
        mimeType: 'image/jpeg',
      }),
    });
    assert.equal(fbRes.status, 200);
    const fbJson = await fbRes.json();
    assert.equal(fbJson.parsed.ocr_provider_used, 'gemini_vision');
    assert.equal(fbJson.parsed.ocr_fallback_used, true);
    assert.equal(fbJson.ocrMeta.providerUsed, 'gemini_vision');
    assert.equal(fbJson.ocrMeta.fallbackUsed, true);
    assert.equal(fbJson.ocrMeta.attempts.length, 2);
    assert.equal(fbJson.ocrMeta.attempts[0].provider, 'sarvam_ocr');
    assert.equal(fbJson.ocrMeta.attempts[0].status, 'failed');
    assert.equal(fbJson.ocrMeta.attempts[1].provider, 'gemini_vision');
    assert.equal(fbJson.ocrMeta.attempts[1].status, 'ok');
    assert.ok(fbJson.trace.resultSummary.includes('OCR: gemini_vision (fallback)'));

    // Also verifies Issue #8 on the returned near-match item (<98% similarity -> suggested SKU + empty category)
    const nearItem = fbJson.parsed.items[0];
    assert.equal(nearItem.matched_sku_id, null);
    assert.ok(nearItem.suggested_sku_id > 0);
    assert.ok(nearItem.suggested_sku_name.includes('Amul Taaza Toned Milk 500ml'));
    assert.equal(nearItem.category, '');
  } finally {
    globalThis.fetch = origFetch;
    db.close();
  }
});

test('Issue #8: ~98% fuzzy matcher, closest suggestion, and required GST category on supplier bill commit', async () => {
  const { db, app } = createTestHarness();
  await db.ensureSeeded();

  try {
    const dash = await (await app.request('/api/dashboard')).json();
    const skus = dash.skus;

    // 1. Exact / unit-spacing normalized match (>= 98%) links automatically
    assert.equal(SKU_AUTO_MATCH_THRESHOLD, 0.98);
    assert.equal(
      computeProductNameSimilarity('Amul Taaza Toned Milk 500 ml', 'Amul Taaza Toned Milk 500ml'),
      1
    );
    const exactMatch = matchProductAgainstCatalog('Amul Taaza Toned Milk 500 ml', skus);
    assert.ok(exactMatch.autoMatchedSku);
    assert.equal(exactMatch.autoMatchedSku.sku_code, 'MLK-AMUL-500');
    assert.equal(exactMatch.needsReview, false);

    // 2. Slight naming variation (< 98%) does NOT auto-link; returns closest DB suggestion instead
    const fuzzyMatch = matchProductAgainstCatalog('Amul Taza Toned Milk 500ml', skus);
    assert.equal(fuzzyMatch.autoMatchedSku, null);
    assert.equal(fuzzyMatch.needsReview, true);
    assert.ok(fuzzyMatch.suggestedSku);
    assert.equal(fuzzyMatch.suggestedSku.sku_code, 'MLK-AMUL-500');
    assert.ok(fuzzyMatch.suggestedSimilarity > 0.8 && fuzzyMatch.suggestedSimilarity < 0.98);

    // 3. POST /api/bill/commit rejects creating a new product without a category (HTTP 400)
    const missingCatRes = await app.request('/api/bill/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: 1,
        invoice_no: 'INV-NOCAT-1',
        items: [
          {
            sku_id: 0,
            create_if_missing: true,
            sku_name: 'Paper Boat Aamras 250ml',
            qty: 10,
            unit_cost: 28,
          },
        ],
      }),
    });
    assert.equal(missingCatRes.status, 400);
    const missingCatJson = await missingCatRes.json();
    assert.match(missingCatJson.error, /category is required/i);

    // 4. POST /api/bill/commit with Product Category creates SKU with accurate GST rate (Aerated Drinks -> 40%)
    const withCatRes = await app.request('/api/bill/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: 1,
        invoice_no: 'INV-CAT-1',
        items: [
          {
            sku_id: 0,
            create_if_missing: true,
            sku_name: 'Thums Up Charged 250ml',
            category: 'Aerated Drinks',
            base_unit: 'bottle',
            selling_price: 40,
            qty: 12,
            unit_cost: 30,
          },
        ],
      }),
    });
    assert.equal(withCatRes.status, 200);

    const dashAfter = await (await app.request('/api/dashboard')).json();
    const created = dashAfter.skus.find((s) => s.name === 'Thums Up Charged 250ml');
    assert.ok(created, 'Expected new product to be created from supplier bill');
    assert.equal(created.category, 'Aerated Drinks');
    assert.equal(created.gst_rate, 40);
  } finally {
    db.close();
  }
});

test('Issues #7 & #8: Bill Scanner i18n includes English, Hindi, and Marathi labels', () => {
  const i18nPath = path.resolve(process.cwd(), 'apps/web/src/lib/bills-i18n.ts');
  const source = fs.readFileSync(i18nPath, 'utf8');
  assert.match(source, /\ben:\s*\{/);
  assert.match(source, /\bhi:\s*\{/);
  assert.match(source, /\bmr:\s*\{/);
  assert.match(source, /उत्पाद श्रेणी/);
  assert.match(source, /उत्पादन श्रेणी/);
  assert.match(source, /Sarvam OCR/);
  assert.match(source, /Gemini Vision/);
});
