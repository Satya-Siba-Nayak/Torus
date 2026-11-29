import {
  addDaysIso,
  CATEGORY_SHELF_LIFE_DEFAULTS,
  normalizeIndianUnit,
  roundMoney,
  roundQty,
  type OcrBillLineItem,
  type OcrBillParseResult,
  type SkuRecord,
} from '@torus/shared';
import {
  getRotatedKeyOrder,
  isAuthOrQuotaFailure,
  isRetryableHttpStatus,
  parseKeyPool,
} from './key-pool.js';
import { extractBillWithSarvamExtract } from './sarvam.js';

const GEMINI_VISION_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
] as const;

const VALID_DOC_TYPES = new Set<NonNullable<OcrBillParseResult['document_type']>>([
  'supplier_bill',
  'product_label',
  'receipt',
  'customer_card',
  'general_note',
]);

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function endOfMonthIso(year: number, month1to12: number): string {
  const lastDay = new Date(Date.UTC(year, month1to12, 0));
  return lastDay.toISOString().slice(0, 10);
}

function parseFlexibleDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^(?:exp(?:iry)?(?:\s*date)?|bb|best\s*before|use\s*by|mfg(?:\s*date)?|packed)[:\s-]*/i, '')
    .trim();
  if (!cleaned) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = cleaned.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, mo - 1, d));
    }
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD/MM/YY
  m = cleaned.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, mo - 1, d));
    }
  }

  // MM/YYYY, MM-YYYY, MM/YY
  m = cleaned.match(/^(\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const mo = Number(m[1]);
    let y = Number(m[2]);
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12) {
      return new Date(`${endOfMonthIso(y, mo)}T00:00:00Z`);
    }
  }

  // DD MMM YYYY or MMM YYYY or MMM-YY
  m = cleaned.match(/^(?:(\d{1,2})[\s.-]+)?([A-Za-z]{3,9})[\s.,-]+(\d{2,4})$/);
  if (m) {
    const mo = MONTH_INDEX[m[2].toLowerCase()];
    if (mo) {
      let y = Number(m[3]);
      if (y < 100) y += 2000;
      if (m[1]) {
        const d = Number(m[1]);
        if (d >= 1 && d <= 31) {
          return new Date(Date.UTC(y, mo - 1, d));
        }
      }
      return new Date(`${endOfMonthIso(y, mo)}T00:00:00Z`);
    }
  }

  return null;
}

export function normalizeExpiryDate(
  rawExpiry?: string | null,
  rawMfg?: string | null,
  shelfLifeDays = 180
): { expiryDate: string; expirySource: 'printed' | 'default_shelf_life' } {
  const direct = parseFlexibleDate(rawExpiry);
  if (direct && !Number.isNaN(direct.getTime())) {
    return { expiryDate: direct.toISOString().slice(0, 10), expirySource: 'printed' };
  }

  const combined = [rawExpiry, rawMfg].filter(Boolean).join(' ');
  const bestBeforeMonths =
    combined.match(
      /\b(?:best\s*before|bb|use\s*by|valid\s*for|shelf\s*life)\s*(\d+)\s*(?:months?|mos?|m)\b/i
    ) || (rawExpiry || '').trim().match(/^(\d+)\s*(?:months?|mos?)$/i);
  if (bestBeforeMonths) {
    const months = Math.max(1, Number(bestBeforeMonths[1]));
    const baseDate = parseFlexibleDate(rawMfg) ?? new Date();
    const target = new Date(
      Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + months, baseDate.getUTCDate())
    );
    return { expiryDate: target.toISOString().slice(0, 10), expirySource: 'printed' };
  }

  const bestBeforeDays =
    combined.match(/\b(?:best\s*before|bb|use\s*by|valid\s*for)\s*(\d+)\s*(?:days?|d)\b/i) ||
    (rawExpiry || '').trim().match(/^(\d+)\s*(?:days?|d)$/i);
  if (bestBeforeDays) {
    const days = Math.max(1, Number(bestBeforeDays[1]));
    const baseDate = parseFlexibleDate(rawMfg) ?? new Date();
    return { expiryDate: addDaysIso(days, baseDate), expirySource: 'printed' };
  }

  return { expiryDate: addDaysIso(shelfLifeDays), expirySource: 'default_shelf_life' };
}

function findMatchingSku(
  skus: SkuRecord[],
  candidateId: number | null | undefined,
  candidateNames: Array<string | undefined>
): SkuRecord | null {
  if (candidateId && Number(candidateId) > 0) {
    const byId = skus.find((s) => s.id === Number(candidateId));
    if (byId) return byId;
  }
  for (const rawName of candidateNames) {
    const q = (rawName || '').trim().toLowerCase();
    if (!q) continue;
    const exact = skus.find(
      (s) =>
        s.name.toLowerCase() === q ||
        s.sku_code.toLowerCase() === q ||
        s.hinglish_aliases.some((a) => a.toLowerCase() === q)
    );
    if (exact) return exact;

    const tokens = q
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    if (tokens.length === 0) continue;
    let best: { sku: SkuRecord; score: number } | null = null;
    for (const s of skus) {
      const target = `${s.name} ${s.hinglish_aliases.join(' ')}`.toLowerCase();
      let hits = 0;
      for (const tok of tokens) {
        if (target.includes(tok)) hits++;
      }
      const score = hits / tokens.length;
      if (score >= 0.5 && (!best || score > best.score)) {
        best = { sku: s, score };
      }
    }
    if (best) return best.sku;
  }
  return null;
}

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
      document_type: 'supplier_bill',
      ocr_engine: 'Bundled Sample Bill',
      raw_text: items.map((i) => i.raw_text).join('\n'),
      assistant_suggestion: `Commit ${items.length} staples restock items from Shree Ganesh Wholesale (SGW-2026-8921)`,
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
    document_type: 'supplier_bill',
    ocr_engine: 'Bundled Sample Bill',
    raw_text: items.map((i) => i.raw_text).join('\n'),
    assistant_suggestion: `Commit ${items.length} dairy & bakery items from Mahavir Dairy (MDB-2026-4418)`,
    items,
    total_amount: roundMoney(items.reduce((s, i) => s + i.line_total, 0)),
  };
}

interface GeminiVisionRawItem {
  raw_text?: string;
  matched_sku_id?: number | null;
  matched_sku_name?: string;
  new_product_name?: string;
  category?: string;
  qty?: number;
  unit?: string;
  unit_cost?: number;
  selling_price?: number;
  expiry_date?: string;
  mfg_date?: string;
  expiry_source?: string;
  confidence?: number;
  amber_flags?: string[];
}

interface GeminiVisionPayload {
  document_type?: string;
  raw_text?: string;
  supplier_name?: string;
  invoice_no?: string;
  invoice_date?: string;
  assistant_suggestion?: string;
  items?: GeminiVisionRawItem[];
}

export async function extractDocumentWithGeminiVision(options: {
  imageBase64: string;
  mimeType?: string;
  filename?: string;
  skus: SkuRecord[];
  geminiApiKeys: string | string[];
  geminiModel?: string;
}): Promise<OcrBillParseResult | null> {
  const rotatedKeys = getRotatedKeyOrder(parseKeyPool(options.geminiApiKeys));
  if (rotatedKeys.length === 0 || !options.imageBase64.trim()) return null;

  const cleanBase64 = options.imageBase64.includes(',')
    ? options.imageBase64.split(',')[1]
    : options.imageBase64;
  const mimeType = (options.mimeType || 'image/jpeg').split(';')[0].trim() || 'image/jpeg';
  const candidates = Array.from(
    new Set([options.geminiModel, ...GEMINI_VISION_MODELS].filter((m): m is string => Boolean(m && m.trim())))
  );

  const skuCatalog = options.skus
    .map(
      (s) =>
        `#${s.id}: ${s.name} (cat:${s.category}, unit:${s.base_unit}, MRP:₹${s.selling_price}, cost:₹${s.cost_price})`
    )
    .join('\n');

  const prompt = `Analyze this retail store image (could be a supplier wholesale bill, product label/packaging with expiry/MRP, customer receipt, customer visiting card, or handwritten note).
Return ONLY valid JSON matching this schema:
{
  "document_type": "supplier_bill" | "product_label" | "receipt" | "customer_card" | "general_note",
  "raw_text": "Clean readable transcription of all text visible in the image (products, quantities, prices, expiry/MFG/best-before dates, names, phones, totals)",
  "supplier_name": "Supplier or brand/store name if visible, else empty string",
  "invoice_no": "Invoice or receipt number if visible, else empty string",
  "invoice_date": "YYYY-MM-DD if visible, else empty string",
  "assistant_suggestion": "One short actionable command the shopkeeper can send to Torus Assistant, e.g. 'Add 10 packs of Maggi to stock expiring 2027-03-15' or 'Create customer Rajesh Traders +91 9820012345' or 'Bill 2 Amul Milk and 1 Bread to Sharma ji'",
  "items": [
    {
      "raw_text": "Original line or label text",
      "matched_sku_id": 12 or null if not in store catalog,
      "matched_sku_name": "Matched catalog product name or extracted product name",
      "new_product_name": "Only if matched_sku_id is null: clean product name",
      "category": "Dairy|Bakery|Staples|Grains|Snacks|Beverages|Personal Care|Household|OTC",
      "qty": 1,
      "unit": "pack|pouch|kg|bottle|loaf|pcs|peti|patta|crate",
      "unit_cost": 0,
      "selling_price": 0,
      "expiry_date": "YYYY-MM-DD or printed expiry/best-before text if visible, else empty string",
      "mfg_date": "Printed MFG date if visible, else empty string",
      "expiry_source": "printed" | "default_shelf_life",
      "confidence": 0.9,
      "amber_flags": ["Any note about smudged text, assumed unit, or missing expiry"]
    }
  ]
}
Store SKU catalog for matching:
${skuCatalog}`;

  const deadKeys = new Set<string>();

  for (const candidateModel of candidates) {
    for (const { key } of rotatedKeys) {
      if (deadKeys.has(key)) continue;

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(key)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  { text: prompt },
                  { inlineData: { mimeType, data: cleanBase64 } },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        });

        if (!res.ok) {
          if (res.status === 404) {
            break;
          }
          if (isAuthOrQuotaFailure(res.status)) {
            deadKeys.add(key);
            continue;
          }
          if (isRetryableHttpStatus(res.status)) {
            continue;
          }
          continue;
        }

        const json = (await res.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const rawContent = (json.candidates?.[0]?.content?.parts ?? [])
          .map((p) => p.text || '')
          .join('\n')
          .trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        if (!rawContent) continue;

        let parsedJson: GeminiVisionPayload;
        try {
          parsedJson = JSON.parse(rawContent) as GeminiVisionPayload;
        } catch {
          continue;
        }

        const today = new Date().toISOString().slice(0, 10);
        const docTypeRaw = String(parsedJson.document_type || 'supplier_bill').trim() as NonNullable<
          OcrBillParseResult['document_type']
        >;
        const documentType = VALID_DOC_TYPES.has(docTypeRaw) ? docTypeRaw : 'supplier_bill';

        const rawItems = Array.isArray(parsedJson.items) ? parsedJson.items : [];
        const normalizedItems: OcrBillLineItem[] = rawItems.map((it, idx) => {
          const matchedSku = findMatchingSku(options.skus, it.matched_sku_id, [
            it.matched_sku_name,
            it.new_product_name,
            it.raw_text,
          ]);

          const rawQty = Math.max(0.01, Number(it.qty || 1));
          const rawUnit = String(it.unit || matchedSku?.base_unit || 'pack').trim();
          const unitConv = matchedSku
            ? normalizeIndianUnit(rawQty, rawUnit, matchedSku)
            : {
                baseQty: roundQty(rawQty),
                baseUnit: rawUnit,
                explanation: `${rawQty} ${rawUnit}`,
                isColloquial: false,
                amberFlag: undefined,
              };

          const shelfDays = matchedSku
            ? matchedSku.default_shelf_life_days ||
              CATEGORY_SHELF_LIFE_DEFAULTS[matchedSku.category] ||
              180
            : CATEGORY_SHELF_LIFE_DEFAULTS[String(it.category || '')] || 180;

          const { expiryDate, expirySource } = normalizeExpiryDate(
            it.expiry_date,
            it.mfg_date,
            shelfDays
          );

          const sellingPrice =
            it.selling_price !== undefined && Number(it.selling_price) > 0
              ? roundMoney(Number(it.selling_price))
              : matchedSku?.selling_price;

          const unitCost =
            it.unit_cost !== undefined && Number(it.unit_cost) > 0
              ? roundMoney(Number(it.unit_cost))
              : matchedSku
                ? matchedSku.cost_price
                : sellingPrice
                  ? roundMoney(sellingPrice * 0.8)
                  : 0;

          const qty = unitConv.baseQty;
          const flags = Array.isArray(it.amber_flags) ? it.amber_flags.map(String).filter(Boolean) : [];
          if (unitConv.isColloquial) {
            flags.push(unitConv.explanation);
          }
          if (unitConv.amberFlag) {
            flags.push(unitConv.amberFlag);
          }
          if (expirySource === 'default_shelf_life' && !flags.some((f) => /expiry|shelf/i.test(f))) {
            flags.push(`Expiry not printed — applied +${shelfDays}d shelf-life rule`);
          }
          if (!matchedSku && !flags.some((f) => /new sku|catalog/i.test(f))) {
            flags.push('New product not in store catalog — will auto-create SKU on commit');
          }

          const displayName =
            matchedSku?.name ||
            (it.new_product_name || it.matched_sku_name || it.raw_text || 'Scanned Product').trim();

          return {
            temp_id: `gv_${idx + 1}_${Date.now().toString().slice(-4)}`,
            raw_text: String(it.raw_text || displayName).trim(),
            matched_sku_id: matchedSku ? matchedSku.id : null,
            matched_sku_name: displayName,
            ...(!matchedSku ? { new_product_name: displayName } : {}),
            ...(sellingPrice !== undefined ? { selling_price: sellingPrice } : {}),
            ...(it.category || matchedSku?.category
              ? { category: String(matchedSku?.category || it.category) }
              : {}),
            qty,
            unit: unitConv.baseUnit,
            converted_base_qty: qty,
            base_unit: unitConv.baseUnit,
            unit_cost: unitCost,
            line_total: roundMoney(qty * unitCost),
            expiry_date: expiryDate,
            expiry_source: expirySource,
            amber_flags: Array.from(new Set(flags)),
            confidence: Math.min(1, Math.max(0.1, Number(it.confidence ?? (matchedSku ? 0.92 : 0.78)))),
          };
        });

        const firstMatchedSku = normalizedItems
          .map((i) => options.skus.find((s) => s.id === i.matched_sku_id))
          .find(Boolean);

        return {
          bill_id: `gv_${Date.now()}`,
          supplier_id: firstMatchedSku?.supplier_id ?? 1,
          supplier_name:
            String(parsedJson.supplier_name || '').trim() ||
            firstMatchedSku?.supplier_name ||
            'Gemini Vision Scanned Document',
          invoice_no:
            String(parsedJson.invoice_no || '').trim() ||
            `SCAN-${Math.floor(1000 + Math.random() * 9000)}`,
          invoice_date: parseFlexibleDate(parsedJson.invoice_date)?.toISOString().slice(0, 10) || today,
          source_mode: 'gemini_vision',
          raw_text: String(parsedJson.raw_text || '').trim(),
          document_type: documentType,
          assistant_suggestion: String(parsedJson.assistant_suggestion || '').trim() || undefined,
          ocr_engine: `Gemini Vision (${candidateModel})`,
          items: normalizedItems,
          total_amount: roundMoney(normalizedItems.reduce((s, i) => s + i.line_total, 0)),
        };
      } catch {
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return null;
}

export async function parseSupplierBill(options: {
  sampleId?: string;
  imageBase64?: string;
  mimeType?: string;
  filename?: string;
  skus: SkuRecord[];
  geminiApiKey?: string;
  geminiApiKeys?: string[];
  geminiModel?: string;
  sarvamApiKey?: string;
  sarvamApiKeys?: string[];
}): Promise<OcrBillParseResult> {
  if (options.sampleId) {
    return buildSampleBillResult(options.sampleId, options.skus);
  }

  // 1. Primary Live OCR: Sarvam Vision 2.1 Document AI (best for Indian bills, handwriting & 22 Indian languages)
  const sarvamPool = parseKeyPool(options.sarvamApiKey, options.sarvamApiKeys);
  const geminiPool = parseKeyPool(options.geminiApiKey, options.geminiApiKeys);
  let sarvamPartialResult: OcrBillParseResult | null = null;

  if (sarvamPool.length > 0 && options.imageBase64) {
    const liveResult = await extractBillWithSarvamExtract(
      options.imageBase64,
      options.mimeType || 'image/jpeg',
      options.skus,
      sarvamPool
    );
    if (liveResult) {
      const normalizedSarvam: OcrBillParseResult = {
        ...liveResult,
        document_type: liveResult.document_type ?? 'supplier_bill',
        ocr_engine: liveResult.ocr_engine ?? 'Sarvam Vision 2.1 OCR',
        raw_text:
          liveResult.raw_text ?? liveResult.items.map((item) => item.raw_text).join('\n'),
        assistant_suggestion:
          liveResult.assistant_suggestion ??
          `Commit ${liveResult.items.length} scanned items from ${liveResult.invoice_no}`,
      };
      // If Sarvam extracted structured items OR no Gemini fallback key exists, return Sarvam immediately
      if (normalizedSarvam.items.length > 0 || geminiPool.length === 0) {
        return normalizedSarvam;
      }
      // Keep Sarvam's raw text in case Gemini Vision fallback fails
      sarvamPartialResult = normalizedSarvam;
    }
  }

  // 2. Fallback Live Multimodal OCR: Gemini Vision (excels at product labels, new SKUs & structured JSON)
  if (geminiPool.length > 0 && options.imageBase64) {
    const visionResult = await extractDocumentWithGeminiVision({
      imageBase64: options.imageBase64,
      mimeType: options.mimeType,
      filename: options.filename,
      skus: options.skus,
      geminiApiKeys: geminiPool,
      geminiModel: options.geminiModel,
    });
    if (visionResult) {
      if (sarvamPartialResult?.raw_text && !visionResult.raw_text) {
        visionResult.raw_text = sarvamPartialResult.raw_text;
      }
      return visionResult;
    }
  }

  if (sarvamPartialResult) {
    return sarvamPartialResult;
  }

  if (options.imageBase64?.trim() && (sarvamPool.length > 0 || geminiPool.length > 0)) {
    throw new Error(
      'Live Vision OCR failed to read this image. Please retake a clearer photo or try again.'
    );
  }

  // 3. Final Demo Fallback when no live AI key succeeded
  const fname = (options.filename || '').toLowerCase();
  if (fname.includes('staple') || fname.includes('ganesh') || fname.includes('atta') || fname.includes('oil')) {
    const sample2 = buildSampleBillResult('sample-bill-2', options.skus);
    sample2.ocr_engine = 'Demo Bill Parser (No AI Key)';
    sample2.items[0]?.amber_flags.push(
      'Demo fallback active — add a Gemini or Sarvam API key in Settings for live Vision OCR'
    );
    return sample2;
  }

  const base = buildSampleBillResult('sample-bill-1', options.skus);
  base.ocr_engine = 'Demo Bill Parser (No AI Key)';
  const maggi = options.skus.find((s) => s.sku_code === 'NOD-MAG-70G');
  if (options.imageBase64) {
    base.invoice_no = `UPL-${Math.floor(1000 + Math.random() * 9000)}`;
    base.items[0].amber_flags.push(
      'Demo fallback active — add a Gemini or Sarvam API key in Settings for live Vision OCR'
    );
    if (maggi && base.items.length < 5) {
      const shelfDays =
        maggi.default_shelf_life_days || CATEGORY_SHELF_LIFE_DEFAULTS[maggi.category] || 180;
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
      base.raw_text = base.items.map((i) => i.raw_text).join('\n');
    }
  }
  return base;
}
