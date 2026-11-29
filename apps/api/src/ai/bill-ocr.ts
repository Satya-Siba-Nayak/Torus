import {
  addDaysIso,
  CATEGORY_SHELF_LIFE_DEFAULTS,
  roundMoney,
  type OcrBillLineItem,
  type OcrBillParseResult,
  type SkuRecord,
} from '@torus/shared';
import { parseKeyPool } from './key-pool.js';
import { extractBillWithSarvamExtract } from './sarvam.js';

export interface SampleBillMeta {
  id: string;
  title: string;
  supplier_name: string;
  invoice_no: string;
  image_url: string;
  description: string;
}

export const BUNDLED_SAMPLE_BILLS: SampleBillMeta[] = [
  {
    id: 'sample-bill-1',
    title: 'Mahavir Dairy & Bakery Bill',
    supplier_name: 'Mahavir Dairy & Bakery Distributors',
    invoice_no: 'MDB-2026-4418',
    image_url: '/samples/mahavir-dairy-bill.svg',
    description: 'Morning perishable crate invoice: Amul Milk, Mother Dairy, Britannia Bread & Eggs (1 missing expiry date)',
  },
  {
    id: 'sample-bill-2',
    title: 'Shree Ganesh Wholesale Bill',
    supplier_name: 'Shree Ganesh Kirana & Staples Wholesale',
    invoice_no: 'SGW-2026-8921',
    image_url: '/samples/ganesh-staples-bill.svg',
    description: 'Restock staples invoice: Aashirvaad Atta, Fortune Oil, Sugar & Tata Tea (unit & cost variance flags)',
  },
];

function buildSampleBillResult(sampleId: string, skus: SkuRecord[]): OcrBillParseResult {
  const byCode = new Map(skus.map((s) => [s.sku_code, s]));
  const today = new Date().toISOString().slice(0, 10);

  if (sampleId === 'sample-bill-2') {
    const atta = byCode.get('ATT-AASH-5KG');
    const oil = byCode.get('OIL-FORT-1L');
    const sugar = byCode.get('SUG-CHNI-LSE');
    const tea = byCode.get('TEA-TATA-250');

    const items: OcrBillLineItem[] = [
      {
        temp_id: 'sgw_1',
        raw_text: 'Aashirvaad Chakki Atta 5kg — 2 Peti (8 Bags) @ ₹218',
        matched_sku_id: atta?.id ?? 6,
        matched_sku_name: atta?.name ?? 'Aashirvaad Shudh Chakki Atta 5kg',
        qty: 8,
        unit: 'bag',
        converted_base_qty: 8,
        base_unit: 'bag',
        unit_cost: 218,
        line_total: roundMoney(8 * 218),
        expiry_date: addDaysIso(90),
        expiry_source: 'default_shelf_life',
        amber_flags: [
          'Converted "2 Peti" → 8 bags (4 bags/peti)',
          'Cost ₹218 (+₹3 vs last cost ₹215) — review margin',
        ],
        confidence: 0.87,
      },
      {
        temp_id: 'sgw_2',
        raw_text: 'Fortune Sunlite Oil 1L — 1 Peti (12 Pouches) @ ₹120',
        matched_sku_id: oil?.id ?? 7,
        matched_sku_name: oil?.name ?? 'Fortune Sunlite Refined Oil 1L',
        qty: 12,
        unit: 'pouch',
        converted_base_qty: 12,
        base_unit: 'pouch',
        unit_cost: 120,
        line_total: roundMoney(12 * 120),
        expiry_date: addDaysIso(180),
        expiry_source: 'printed',
        amber_flags: [],
        confidence: 0.96,
      },
      {
        temp_id: 'sgw_3',
        raw_text: 'Loose Cheeni S-30 — 25 kg Bori @ ₹40/kg',
        matched_sku_id: sugar?.id ?? 11,
        matched_sku_name: sugar?.name ?? 'Refined Sugar / Cheeni (Loose)',
        qty: 25,
        unit: 'kg',
        converted_base_qty: 25,
        base_unit: 'kg',
        unit_cost: 40,
        line_total: roundMoney(25 * 40),
        expiry_date: addDaysIso(365),
        expiry_source: 'default_shelf_life',
        amber_flags: ['Loose sack has no printed expiry — applied 365-day Staples shelf-life rule'],
        confidence: 0.91,
      },
      {
        temp_id: 'sgw_4',
        raw_text: 'Tata Tea Gold 250g — 10 Pkt @ ₹142',
        matched_sku_id: tea?.id ?? 16,
        matched_sku_name: tea?.name ?? 'Tata Tea Gold 250g',
        qty: 10,
        unit: 'pack',
        converted_base_qty: 10,
        base_unit: 'pack',
        unit_cost: 142,
        line_total: roundMoney(10 * 142),
        expiry_date: addDaysIso(300),
        expiry_source: 'printed',
        amber_flags: [],
        confidence: 0.95,
      },
    ];

    return {
      bill_id: 'sample-bill-2',
      supplier_id: 2,
      supplier_name: 'Shree Ganesh Kirana & Staples Wholesale',
      invoice_no: 'SGW-2026-8921',
      invoice_date: today,
      source_mode: 'zero_key_demo',
      items,
      total_amount: roundMoney(items.reduce((s, i) => s + i.line_total, 0)),
    };
  }

  // Default: sample-bill-1 (Mahavir Dairy & Bakery Distributors)
  const amul = byCode.get('MLK-AMUL-500');
  const md = byCode.get('MLK-MD-1000');
  const bread = byCode.get('BRD-BRIT-400');
  const eggs = byCode.get('EGG-FARM-001');

  const items: OcrBillLineItem[] = [
    {
      temp_id: 'mdb_1',
      raw_text: 'Amul Taaza 500ml — 1 Crate (24 Pch) @ ₹25',
      matched_sku_id: amul?.id ?? 1,
      matched_sku_name: amul?.name ?? 'Amul Taaza Toned Milk 500ml',
      qty: 24,
      unit: 'pouch',
      converted_base_qty: 24,
      base_unit: 'pouch',
      unit_cost: 25,
      line_total: roundMoney(24 * 25),
      expiry_date: addDaysIso(3),
      expiry_source: 'default_shelf_life',
      amber_flags: ['Dairy crate expiry not stamped — defaulted to +3 days shelf-life rule'],
      confidence: 0.88,
    },
    {
      temp_id: 'mdb_2',
      raw_text: 'Mother Dairy Full Cream 1L — 10 Pch @ ₹62',
      matched_sku_id: md?.id ?? 2,
      matched_sku_name: md?.name ?? 'Mother Dairy Full Cream Milk 1L',
      qty: 10,
      unit: 'pouch',
      converted_base_qty: 10,
      base_unit: 'pouch',
      unit_cost: 62,
      line_total: roundMoney(10 * 62),
      expiry_date: addDaysIso(3),
      expiry_source: 'printed',
      amber_flags: [],
      confidence: 0.95,
    },
    {
      temp_id: 'mdb_3',
      raw_text: 'Britannia Brown Bread 400g — 8 Loaves @ ₹42',
      matched_sku_id: bread?.id ?? 3,
      matched_sku_name: bread?.name ?? 'Britannia Brown Bread 400g',
      qty: 8,
      unit: 'loaf',
      converted_base_qty: 8,
      base_unit: 'loaf',
      unit_cost: 42,
      line_total: roundMoney(8 * 42),
      expiry_date: addDaysIso(4),
      expiry_source: 'default_shelf_life',
      amber_flags: ['Handwritten qty "8" slightly smudged — verify count'],
      confidence: 0.79,
    },
    {
      temp_id: 'mdb_4',
      raw_text: 'Farm White Eggs — 1 Tray (30 Pcs) @ ₹5.50',
      matched_sku_id: eggs?.id ?? 5,
      matched_sku_name: eggs?.name ?? 'Fresh Farm White Eggs',
      qty: 30,
      unit: 'pcs',
      converted_base_qty: 30,
      base_unit: 'pcs',
      unit_cost: 5.5,
      line_total: roundMoney(30 * 5.5),
      expiry_date: addDaysIso(12),
      expiry_source: 'default_shelf_life',
      amber_flags: ['Converted "1 Tray" → 30 pcs; applied 12-day Eggs shelf-life rule'],
      confidence: 0.9,
    },
  ];

  return {
    bill_id: 'sample-bill-1',
    supplier_id: 1,
    supplier_name: 'Mahavir Dairy & Bakery Distributors',
    invoice_no: 'MDB-2026-4418',
    invoice_date: today,
    source_mode: 'zero_key_demo',
    items,
    total_amount: roundMoney(items.reduce((s, i) => s + i.line_total, 0)),
  };
}

export async function parseSupplierBill(options: {
  sampleId?: string;
  imageBase64?: string;
  mimeType?: string;
  filename?: string;
  skus: SkuRecord[];
  sarvamApiKey?: string;
  sarvamApiKeys?: string[];
}): Promise<OcrBillParseResult> {
  if (options.sampleId) {
    return buildSampleBillResult(options.sampleId, options.skus);
  }

  // Live AI Mode: Try Sarvam Extract if any key & image are provided
  const sarvamPool = parseKeyPool(options.sarvamApiKey, options.sarvamApiKeys);
  if (sarvamPool.length > 0 && options.imageBase64) {
    const liveResult = await extractBillWithSarvamExtract(
      options.imageBase64,
      options.mimeType || 'image/jpeg',
      options.skus,
      sarvamPool
    );
    if (liveResult) return liveResult;
  }

  // Fallback for uploaded image in Zero-Key Demo Mode: infer realistic Indian bill from filename or default
  const fname = (options.filename || '').toLowerCase();
  if (fname.includes('staple') || fname.includes('ganesh') || fname.includes('atta') || fname.includes('oil')) {
    return buildSampleBillResult('sample-bill-2', options.skus);
  }

  const base = buildSampleBillResult('sample-bill-1', options.skus);
  const maggi = options.skus.find((s) => s.sku_code === 'NOD-MAG-70G');
  if (maggi && options.imageBase64) {
    const shelfDays = maggi.default_shelf_life_days || CATEGORY_SHELF_LIFE_DEFAULTS[maggi.category] || 180;
    base.invoice_no = `UPL-${Math.floor(1000 + Math.random() * 9000)}`;
    base.items[0].amber_flags.push('Zero-Key Demo OCR preview — add Sarvam API key in Settings for live Sarvam Extract');
    if (base.items.length < 5) {
      base.items.push({
        temp_id: 'upl_maggi',
        raw_text: 'Maggi Masala 70g — 1 Peti (24 Packs) @ ₹12',
        matched_sku_id: maggi.id,
        matched_sku_name: maggi.name,
        qty: 24,
        unit: 'pack',
        converted_base_qty: 24,
        base_unit: 'pack',
        unit_cost: 12,
        line_total: 288,
        expiry_date: addDaysIso(shelfDays),
        expiry_source: 'default_shelf_life',
        amber_flags: ['Converted "1 Peti" → 24 packs'],
        confidence: 0.85,
      });
      base.total_amount = roundMoney(base.items.reduce((s, i) => s + i.line_total, 0));
    }
  }
  return base;
}
