import type { ConfidenceFlag, KhataCustomer, SkuRecord } from '@torus/shared';

export interface ParsedSaleItem {
  sku: SkuRecord;
  rawQty: number;
  rawUnit?: string;
  preferNewestBatch: boolean;
  confidence: number;
  segmentText: string;
}

export interface HinglishParseResult {
  intent:
    | 'sale'
    | 'undo'
    | 'briefing'
    | 'restock'
    | 'khata_payment'
    | 'create_customer'
    | 'add_stock'
    | 'create_supplier'
    | 'fridge_watch'
    | 'staff_log'
    | 'cctv_floor'
    | 'query'
    | 'unknown';
  queryKind?: 'sku_lookup' | 'khata_lookup' | 'customer_history';
  queryTarget?: string;
  addonAction?: 'in' | 'out' | 'list' | 'scan';
  cleanedTranscript: string;
  selfCorrectionApplied: string | null;
  items: ParsedSaleItem[];
  paymentMode: 'sale_cash' | 'sale_upi' | 'sale_khata';
  customer: KhataCustomer | null;
  newCustomer?: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    gstin?: string;
    credit_limit?: number;
    opening_balance?: number;
  };
  newSupplier?: {
    name: string;
    contact_name?: string;
    whatsapp_phone?: string;
    category?: string;
    lead_time_days?: number;
  };
  stockAction?: {
    sku?: SkuRecord;
    skuQuery: string;
    qty: number;
    baseUnit?: string;
    sellingPrice?: number;
    unitCost?: number;
    expiryDate?: string;
    category?: string;
  };
  paymentAmount?: number;
  confidenceFlags: ConfidenceFlag[];
}

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1,
  aik: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  tin: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhe: 6,
  che: 6,
  six: 6,
  saat: 7,
  seven: 7,
  aath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
  barah: 12,
  aadha: 0.5,
  adha: 0.5,
  half: 0.5,
  dedh: 1.5,
  dhai: 2.5,
  sawa: 1.25,
  paune: 0.75,
};

const UNIT_PATTERNS: Array<{ regex: RegExp; canonical: string }> = [
  { regex: /\b(aadha\s+kilo|adha\s+kilo|half\s+kg)\b/i, canonical: 'aadha kilo' },
  { regex: /\b(paav|pao|pav)\b/i, canonical: 'paav' },
  { regex: /\b(darjan|dozen|doz|darzan)\b/i, canonical: 'darjan' },
  { regex: /\b(patta|patte|strip|lada)\b/i, canonical: 'patta' },
  { regex: /\b(peti|petti|crate|box|carton|tray)\b/i, canonical: 'peti' },
  { regex: /\b(kilo|kg|kgs)\b/i, canonical: 'kg' },
  { regex: /\b(gram|grams|gm|gms|g)\b/i, canonical: 'g' },
  { regex: /\b(pouch|pouches|thaili|packet|packets|pkt|pack|packs)\b/i, canonical: 'pack' },
  { regex: /\b(bottle|bottles|botal)\b/i, canonical: 'bottle' },
  { regex: /\b(loaf|loaves)\b/i, canonical: 'loaf' },
  { regex: /\b(bag|bags|bori)\b/i, canonical: 'bag' },
  { regex: /\b(sachet|sachets)\b/i, canonical: 'sachet' },
  { regex: /\b(jar|jars)\b/i, canonical: 'jar' },
];

const NEWEST_OVERRIDE_REGEX =
  /\b(aaj\s*wala|aaj\s*ka|naya\s*batch|naye\s*wala|fresh\s*wala|fresh\s*batch|new\s*batch|fresh\s*crate|aaj\s*ki)\b/i;

function applyMidSentenceSelfCorrections(text: string): {
  cleaned: string;
  correctionNote: string | null;
} {
  let cleaned = text;
  const notes: string[] = [];

  // Pattern 1: "<num1> nahi <num2>" or "<num1> nahi, <num2>" or "<num1> sorry <num2>"
  const numCorrection =
    /\b(\d+(?:\.\d+)?|ek|do|teen|tin|char|chaar|paanch|panch|chhe|che|saat|aath|nau|das|aadha|adha)\s*(?:nahi(?:\s+nahi)?|nai|sorry|ruko|galat|matlb|matlab)\s*,?\s*(\d+(?:\.\d+)?|ek|do|teen|tin|char|chaar|paanch|panch|chhe|che|saat|aath|nau|das|aadha|adha)\b/gi;

  cleaned = cleaned.replace(numCorrection, (full, oldVal, newVal) => {
    notes.push(`Self-corrected "${oldVal}" → "${newVal}"`);
    return String(newVal);
  });

  // Pattern 2: "<unit1> nahi <unit2>" e.g. "kilo nahi paav"
  const unitCorrection =
    /\b(kilo|kg|darjan|patta|peti|paav|pao|packet|pouch)\s+(?:nahi(?:\s+nahi)?|sorry|ruko)\s+(kilo|kg|darjan|patta|peti|paav|pao|packet|pouch)\b/gi;
  cleaned = cleaned.replace(unitCorrection, (_full, oldU, newU) => {
    notes.push(`Self-corrected unit "${oldU}" → "${newU}"`);
    return String(newU);
  });

  // Pattern 3: "<qty1> <unit1> nahi <qty2> <unit2>"
  const phraseCorrection =
    /\b(\d+|ek|do|teen|char|paanch)\s+(kilo|kg|darjan|patta|peti|paav|pao|packet|pouch)\s+(?:nahi(?:\s+nahi)?|sorry|ruko)\s+(\d+|ek|do|teen|char|paanch)\s+(kilo|kg|darjan|patta|peti|paav|pao|packet|pouch)\b/gi;
  cleaned = cleaned.replace(phraseCorrection, (_full, q1, u1, q2, u2) => {
    notes.push(`Self-corrected "${q1} ${u1}" → "${q2} ${u2}"`);
    return `${q2} ${u2}`;
  });

  // Pattern 4: Full clause reset "nahi nahi ..." or "sorry ruko ..."
  const clauseReset = /^(.+?)\b(?:nahi\s+nahi|sorry\s+ruko|galat\s+bola)\b[,:\s]+(.+)$/i;
  const resetMatch = cleaned.match(clauseReset);
  if (resetMatch && resetMatch[2].trim().length > 4) {
    notes.push(`Discarded earlier phrase "${resetMatch[1].trim()}" after self-correction`);
    cleaned = resetMatch[2].trim();
  }

  return {
    cleaned,
    correctionNote: notes.length > 0 ? notes.join('; ') : null,
  };
}

function parseNumberToken(token: string): number | null {
  const t = token.trim().toLowerCase();
  if (/^\d+(?:\.\d+)?$/.test(t)) return Number(t);
  if (t in HINDI_NUMBERS) return HINDI_NUMBERS[t];
  return null;
}

function findBestCustomer(text: string, customers: KhataCustomer[]): KhataCustomer | null {
  const lower = text.toLowerCase();
  let best: { customer: KhataCustomer; score: number } | null = null;
  for (const c of customers) {
    const terms = [c.name.toLowerCase(), ...c.aliases.map((a) => a.toLowerCase())];
    for (const term of terms) {
      if (term.length >= 3 && lower.includes(term)) {
        const score = term.length;
        if (!best || score > best.score) {
          best = { customer: c, score };
        }
      }
    }
  }
  return best?.customer ?? null;
}

function matchBestSkuInSegment(
  segment: string,
  skus: SkuRecord[]
): { sku: SkuRecord; score: number; matchedTerm: string } | null {
  const lower = segment.toLowerCase();
  let best: { sku: SkuRecord; score: number; matchedTerm: string } | null = null;

  for (const sku of skus) {
    const candidates = [sku.name.toLowerCase(), ...sku.hinglish_aliases.map((a) => a.toLowerCase())];
    for (const cand of candidates) {
      if (cand.length < 3) continue;
      // Always require word boundary match so unit words like "patta" never substring-match "atta"
      const escaped = cand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRegex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (boundaryRegex.test(lower)) {
        const score = 80 + cand.length * 2;
        if (!best || score > best.score) {
          best = { sku, score, matchedTerm: cand };
        }
      }
    }
  }
  return best;
}

function extractQtyAndUnit(segment: string): {
  qty: number;
  unit?: string;
  inferredQty: boolean;
} {
  let unit: string | undefined;
  for (const up of UNIT_PATTERNS) {
    if (up.regex.test(segment)) {
      unit = up.canonical;
      break;
    }
  }

  // Handle "aadha kilo" directly without explicit leading number
  if (unit === 'aadha kilo') {
    return { qty: 1, unit: 'aadha kilo', inferredQty: false };
  }

  // Look for explicit numeric or Hindi number token
  const tokens = segment
    .toLowerCase()
    .replace(/[,।.!?]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (let i = 0; i < tokens.length; i++) {
    const val = parseNumberToken(tokens[i]);
    if (val !== null) {
      // Avoid matching "500ml", "70g", "100g", "750ml", "300g" if attached to SKU size
      const next = tokens[i + 1] ?? '';
      if (['ml', 'g'].includes(next) && [70, 100, 250, 300, 400, 500, 750].includes(val)) {
        continue;
      }
      return { qty: val, unit, inferredQty: false };
    }
  }

  return { qty: 1, unit, inferredQty: true };
}

export function parseHinglishCommand(
  transcript: string,
  skus: SkuRecord[],
  customers: KhataCustomer[]
): HinglishParseResult {
  const raw = transcript.trim();
  const lower = raw.toLowerCase();
  const confidenceFlags: ConfidenceFlag[] = [];

  // 1. Undo Intent
  if (
    /\b(undo|roll\s*back|rollback|pichli\s*entry\s*hata|last\s*entry\s*(hata|cancel|undo)|cancel\s*last|wapas\s*kar)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'undo',
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  // 2. Morning Galla Briefing Intent
  if (
    /\b(kya\s*dhyan\s*rakhna|morning\s*briefing|galla\s*briefing|subah\s*ka\s*(hisaab|briefing|update)|expir|dead\s*stock|aaj\s*ka\s*briefing)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'briefing',
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  // 3. WhatsApp Restock Intent
  if (
    /\b(whatsapp|restock|reorder|supplier\s*ko\s*(order|message)|maal\s*mangwa|order\s*bana|purchase\s*order)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'restock',
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  if (/\b(fridge|freezer|chiller|deep\s*freezer|temperature|thanda\s*kitna)\b/i.test(lower)) {
    return {
      intent: 'fridge_watch',
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  if (/\b(cctv|camera|walk[\s-]*out|shelf\s*attention)\b/i.test(lower)) {
    return {
      intent: 'cctv_floor',
      addonAction: /\b(scan|frame)\b/i.test(lower) ? 'scan' : 'list',
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  if (/\b(sign[\s-]*in|sign[\s-]*out|punch|attendance|employee\s*log|staff\s*log|haziri)\b/i.test(lower)) {
    const action = /\b(sign[\s-]*out|punch[\s-]*out|nikla|nikli)\b/i.test(lower) ? 'out' : /\b(sign[\s-]*in|punch[\s-]*in|aaya|aayi)\b/i.test(lower) ? 'in' : 'list';
    const name = raw
      .replace(/\b(sign[\s-]*in|sign[\s-]*out|punch[\s-]*in|punch[\s-]*out|attendance|employee\s*log|staff\s*log|haziri|karo|kar|do)\b/gi, '')
      .trim();
    return {
      intent: 'staff_log',
      addonAction: action,
      queryTarget: name,
      cleanedTranscript: raw,
      selfCorrectionApplied: null,
      items: [],
      paymentMode: 'sale_cash',
      customer: null,
      confidenceFlags: [],
    };
  }

  // 3.2 Add / Create New Customer Intent ("Add a customer named K. R. Joshi to the list", "Naya customer Ravi Sharma add karo")
  const addCustomerIntent =
    /\b(add|create|new|register|save|naya|naye|jod|jodo)\b[\s\S]*\b(customer|grahak|client|account)\b|\b(customer|grahak)\b[\s\S]*\b(add|create|bana|banao|jod|jodo|save)\b/i.test(
      raw
    );
  if (addCustomerIntent) {
    let extractedName = '';
    const phoneMatch = raw.match(/(?:\+91[\s-]?)?([6-9]\d{9})\b/);
    const phone = phoneMatch ? (phoneMatch[0].startsWith('+') ? phoneMatch[0] : `+91${phoneMatch[1]}`) : undefined;

    const emailMatch = raw.match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
    const email = emailMatch ? emailMatch[1].trim().toLowerCase() : undefined;

    const gstinMatch = raw.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d])\b/i);
    const gstin = gstinMatch ? gstinMatch[1].toUpperCase() : undefined;

    const limitMatch = raw.match(/\b(?:credit\s*limit|limit)\s*(?:of|is|:|₹|rs\.?)?\s*(\d+(?:\.\d+)?)/i);
    const creditLimit = limitMatch ? Number(limitMatch[1]) : undefined;

    const addressMatch = raw.match(
      /\b(?:address|from|lives?\s+(?:at|in)|rehta\s+hai|pata)\s*(?:is|:)?\s*([^.,\n]+?)(?=\s*(?:\bphone\b|\bmobile\b|\bnumber\b|\bemail\b|\bgst|\bcredit\b|\blimit\b|$))/i
    );
    const address = addressMatch ? addressMatch[1].trim() : undefined;

    // Try explicit "named <Name>" / "name <Name>" / "naam <Name>" first
    const namedMatch = raw.match(
      /\b(?:named|called|name\s+is|name|naam)\s+([A-Za-z][A-Za-z.\s'-]{1,48}?)(?=\s*(?:\bto\s+the\b|\bin\s+the\b|\bto\s+list\b|\bto\s+my\b|\bphone\b|\bmobile\b|\bnumber\b|\bemail\b|\bgst|\baddress\b|\bfrom\b|\bwith\b|\blimit\b|\bcredit\b|\badd\s+kar|\bkar\s*do|\bkaro|$|[,\n]))/i
    );
    if (namedMatch?.[1]) {
      extractedName = namedMatch[1].trim();
    } else {
      // Pattern: "add [a] [new] customer <Name>" or "naya customer <Name> add karo"
      const afterCust = raw.match(
        /\b(?:customer|grahak|client)\s+([A-Za-z][A-Za-z.\s'-]{1,48}?)(?=\s*(?:\bto\s+the\b|\bin\s+the\b|\bto\s+list\b|\bphone\b|\bmobile\b|\bemail\b|\bgst|\baddress\b|\bfrom\b|\bwith\b|\blimit\b|\badd\b|\bkar|\bjod|$|[,\n]))/i
      );
      if (afterCust?.[1]) {
        extractedName = afterCust[1].trim();
      } else {
        // Pattern: "add <Name> as a customer" / "add <Name> to customer list"
        const beforeCust = raw.match(
          /\b(?:add|create|register|save)\s+([A-Za-z][A-Za-z.\s'-]{1,48}?)(?=\s+(?:as\s+(?:a\s+)?(?:new\s+)?customer|to\s+(?:the\s+|my\s+)?customer))/i
        );
        if (beforeCust?.[1]) {
          extractedName = beforeCust[1].trim();
        }
      }
    }

    // Strip trailing sentence punctuation (but keep initials like "K. R. Joshi")
    extractedName = extractedName.replace(/[?!,;]+$/g, '').replace(/\s+/g, ' ').trim();
    // Only strip a trailing dot if the last word is >= 3 chars (e.g. "Joshi.") not an initial like "R."
    extractedName = extractedName.replace(/\b([A-Za-z]{2,})\.$/, '$1');

    if (extractedName.length >= 2) {
      return {
        intent: 'create_customer',
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: null,
        newCustomer: {
          name: extractedName,
          phone,
          email,
          address,
          gstin,
          credit_limit: creditLimit,
        },
        confidenceFlags: [],
      };
    }
  }

  // 3.3 Add / Create Supplier Intent ("Add supplier Metro Wholesale phone 9820012345 category Beverages")
  const addSupplierIntent =
    /\b(add|create|new|register|save|naya|naye|jod|jodo)\b[\s\S]*\b(supplier|distributor|vendor|wholesaler|dealer)\b|\b(supplier|distributor|vendor)\b[\s\S]*\b(add|create|bana|banao|jod|jodo|save)\b/i.test(
      raw
    );
  if (addSupplierIntent) {
    const phoneMatch = raw.match(/(?:\+91[\s-]?)?([6-9]\d{9})\b/);
    const whatsappPhone = phoneMatch
      ? phoneMatch[0].startsWith('+')
        ? phoneMatch[0]
        : `+91${phoneMatch[1]}`
      : undefined;
    const catMatch = raw.match(
      /\bcategory\s*(?:is|:)?\s*([A-Za-z&\s]{2,32}?)(?=\s*(?:\bphone\b|\bmobile\b|\bwhatsapp\b|\bcontact\b|\blead\b|$|[,\n]))/i
    );
    const contactMatch = raw.match(
      /\bcontact(?:\s*name)?\s*(?:is|:)?\s*([A-Za-z.\s'-]{2,40}?)(?=\s*(?:\bphone\b|\bmobile\b|\bwhatsapp\b|\bcategory\b|\blead\b|$|[,\n]))/i
    );
    const leadMatch = raw.match(/\blead\s*(?:time)?\s*(?:is|:)?\s*(\d+)\s*(?:days?)?/i);

    let supplierName = '';
    const namedSup = raw.match(
      /\b(?:named|called|name\s+is|name|naam)\s+([A-Za-z0-9][A-Za-z0-9.&'\s-]{1,48}?)(?=\s*(?:\bphone\b|\bmobile\b|\bwhatsapp\b|\bcontact\b|\bcategory\b|\blead\b|\badd\b|$|[,\n]))/i
    );
    if (namedSup?.[1]) {
      supplierName = namedSup[1].trim();
    } else {
      const afterSup = raw.match(
        /\b(?:supplier|distributor|vendor|wholesaler|dealer)\s+([A-Za-z0-9][A-Za-z0-9.&'\s-]{1,48}?)(?=\s*(?:\bphone\b|\bmobile\b|\bwhatsapp\b|\bcontact\b|\bcategory\b|\blead\b|\bwith\b|\badd\b|\bkar|$|[,\n]))/i
      );
      if (afterSup?.[1]) {
        supplierName = afterSup[1].trim();
      }
    }
    supplierName = supplierName.replace(/[?!,;]+$/g, '').replace(/\s+/g, ' ').trim();
    if (supplierName.length >= 2) {
      return {
        intent: 'create_supplier',
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: null,
        newSupplier: {
          name: supplierName,
          contact_name: contactMatch?.[1]?.trim(),
          whatsapp_phone: whatsappPhone,
          category: catMatch?.[1]?.trim(),
          lead_time_days: leadMatch ? Number(leadMatch[1]) : undefined,
        },
        confidenceFlags: [],
      };
    }
  }

  // 3.4 Add Stock / Create SKU Intent ("Add 15 pouches of Amul milk expiring 2026-12-05", "Add 20 packs of Parle-G at ₹10")
  const addStockIntent =
    /\b(add\s+stock|receive\s+stock|stock\s+in|create\s+(?:sku|product|item)|new\s+(?:sku|product))\b/i.test(
      raw
    ) ||
    (/^\s*(?:add|receive)\b/i.test(raw) &&
      !/\b(customer|grahak|client|supplier|distributor|vendor)\b/i.test(lower) &&
      (/\b(?:expir|exp|to\s+stock|in\s+stock|opening\s*qty)\b/i.test(lower) ||
        /(?:₹|rs\.?|\bat\s+\d)/i.test(lower) ||
        /\b\d+(?:\.\d+)?\s*(?:packs?|pouches?|kg|kilo|bottles?|loaves?|bags?|pcs|sachets?|jars?|patta|peti|crates?|boxes?)?\s+(?:of\s+)?[a-z]/i.test(
          raw
        )));

  if (addStockIntent) {
    let expiryDate: string | undefined;
    const isoExp = raw.match(/\b(?:expiring|expiry|exp|best\s*before)\s*(?:on|date|:)?\s*(\d{4}-\d{2}-\d{2})\b/i);
    const dmyExp = raw.match(/\b(?:expiring|expiry|exp|best\s*before)\s*(?:on|date|:)?\s*(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})\b/i);
    if (isoExp?.[1]) {
      expiryDate = isoExp[1];
    } else if (dmyExp) {
      let yr = Number(dmyExp[3]);
      if (yr < 100) yr += 2000;
      expiryDate = `${yr}-${String(Number(dmyExp[2])).padStart(2, '0')}-${String(Number(dmyExp[1])).padStart(2, '0')}`;
    }

    const priceMatch = raw.match(
      /(?:\bat\s*(?:₹|rs\.?)?\s*|₹\s*|\brs\.?\s*|\b(?:mrp|price|selling\s*price)\s*(?:is|of|:)?\s*(?:₹|rs\.?)?\s*)(\d+(?:\.\d+)?)/i
    );
    const costMatch = raw.match(
      /\b(?:cost(?:\s*price)?)\s*(?:is|of|:)?\s*(?:₹|rs\.?)?\s*(\d+(?:\.\d+)?)/i
    );
    const catMatch = raw.match(
      /\bcategory\s*(?:is|:)?\s*([A-Za-z&\s]{2,28}?)(?=\s*(?:\bat\b|\bexpir|\bprice\b|\bcost\b|\bopening\b|₹|$|[,\n]))/i
    );

    const { qty, unit } = extractQtyAndUnit(raw);
    const skuPart = raw
      .replace(/^\s*(?:add\s+stock|receive\s+stock|stock\s+in|create\s+(?:sku|product|item)|add|receive)\b/i, ' ')
      .replace(/\b(?:expiring|expiry|exp|best\s*before)\s*(?:on|date|:)?\s*(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/gi, ' ')
      .replace(/(?:\bat\s*(?:₹|rs\.?)?\s*|₹\s*|\brs\.?\s*|\b(?:mrp|price|selling\s*price)\s*(?:is|of|:)?\s*(?:₹|rs\.?)?\s*)\d+(?:\.\d+)?/gi, ' ')
      .replace(/\b(?:cost(?:\s*price)?)\s*(?:is|of|:)?\s*(?:₹|rs\.?)?\s*\d+(?:\.\d+)?/gi, ' ')
      .replace(/\bcategory\s*(?:is|:)?\s*[A-Za-z&\s]{2,28}/gi, ' ')
      .replace(/\b(?:to\s+stock|in\s+stock|opening\s*qty(?:\s*of)?)\b/gi, ' ')
      .replace(/^\s*\d+(?:\.\d+)?\s*(?:pouches?|packs?|pkts?|packets?|kgs?|kilos?|bottles?|loaves?|bags?|pcs|pieces?|sachets?|jars?|patta|peti|crates?|boxes?)?\s*(?:of\s+)?/i, ' ')
      .replace(/[?!,;]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (skuPart.length >= 2) {
      const matched = matchBestSkuInSegment(skuPart, skus);
      let matchedSku: SkuRecord | undefined = matched?.sku;
      if (matchedSku) {
        const skuText = `${matchedSku.name} ${matchedSku.hinglish_aliases.join(' ')}`.toLowerCase();
        const queryTokens = skuPart
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3);
        const allTokensKnown =
          queryTokens.length > 0 && queryTokens.every((t) => skuText.includes(t));
        if (!allTokensKnown && (priceMatch || (queryTokens.length >= 2 && !skuText.includes(queryTokens[0])))) {
          matchedSku = undefined;
        }
      }
      return {
        intent: 'add_stock',
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: null,
        stockAction: {
          sku: matchedSku,
          skuQuery: skuPart,
          qty: qty > 0 ? qty : 1,
          baseUnit: unit,
          sellingPrice: priceMatch ? Number(priceMatch[1]) : undefined,
          unitCost: costMatch ? Number(costMatch[1]) : undefined,
          expiryDate,
          category: catMatch?.[1]?.trim(),
        },
        confidenceFlags: [],
      };
    }
  }

  // 3.5 Natural Language Shop Queries (customer purchase history, balances, stock checks)
  const isQuestion =
    /\b(kitna|kitne|kya|how\s+much|how\s+many|check|show|batao|bata|dikhao|dikha|list|history|liya|khareeda|khareed|bought|purchased|ordered|orders?|invoices?|bills?|details?|info|sab\s+kuch|bacha|bache|available|stock\s+of|balance|baaki|baki|owes?|pending|dues|total\s+khata|report)\b/i.test(
      lower
    ) || raw.endsWith('?');

  const isExplicitSaleCommand =
    /\b(khate\s+mein\s+likh|udhaar\s+likh|bill\s+bana|dedo|de\s+do|bech\s+do|cash\s*$|upi\s*$)\b/i.test(
      lower
    );

  if (isQuestion && !isExplicitSaleCommand) {
    const qCustomer = findBestCustomer(raw, customers);
    if (qCustomer) {
      return {
        intent: 'query',
        queryKind: 'customer_history',
        queryTarget: qCustomer.name,
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: qCustomer,
        confidenceFlags: [],
      };
    }

    if (/\b(khata|baaki|baki|udhaar|udhar|owes?|dues|receivables?|customers?)\b/i.test(lower)) {
      return {
        intent: 'query',
        queryKind: 'khata_lookup',
        queryTarget: undefined,
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: null,
        confidenceFlags: [],
      };
    }

    const qSku = matchBestSkuInSegment(raw, skus);
    if (
      qSku ||
      /\b(stocks?|inventory|items?|products?|bacha|bache|batch|available|price|rate|mrp)\b/i.test(
        lower
      )
    ) {
      return {
        intent: 'query',
        queryKind: 'sku_lookup',
        queryTarget: qSku?.sku.name || raw,
        cleanedTranscript: raw,
        selfCorrectionApplied: null,
        items: [],
        paymentMode: 'sale_cash',
        customer: null,
        confidenceFlags: [],
      };
    }
  }

  // Apply mid-sentence self-corrections before parsing sales / khata
  const { cleaned, correctionNote } = applyMidSentenceSelfCorrections(raw);
  if (correctionNote) {
    confidenceFlags.push({
      field: 'self_correction',
      label: 'Quantity Adjusted',
      value: correctionNote,
      reason: 'Used the revised value from the voice input',
      severity: 'amber',
      confidence: 0.86,
    });
  }

  const cleanedLower = cleaned.toLowerCase();
  const customer = findBestCustomer(cleaned, customers);

  // 4. Khata Payment Intent ("Sharma ji ne 200 rupay jama kiye / diye")
  if (
    customer &&
    /\b(jama|diya|diye|paid|payment|settle|wapas\s*diye|chuka)\b/i.test(cleanedLower) &&
    !/\b(le\s*gaye|khate\s*mein\s*likh|udhaar\s*likh|dedo|de\s*do)\b/i.test(cleanedLower)
  ) {
    const amtMatch = cleanedLower.match(/(\d+(?:\.\d+)?)\s*(?:rs|rupay|rupees|₹)?/);
    const amount = amtMatch ? Number(amtMatch[1]) : 0;
    if (amount > 0) {
      return {
        intent: 'khata_payment',
        cleanedTranscript: cleaned,
        selfCorrectionApplied: correctionNote,
        items: [],
        paymentMode: 'sale_cash',
        customer,
        paymentAmount: amount,
        confidenceFlags,
      };
    }
  }

  // 5. Payment Mode Detection
  let paymentMode: 'sale_cash' | 'sale_upi' | 'sale_khata' = 'sale_cash';
  const hasKhataKeyword = /\b(khata|khate|udhaar|udhar|credit|likh\s*do|likh\s*de|baaki|account)\b/i.test(
    cleanedLower
  );
  const hasUpiKeyword = /\b(upi|gpay|phonepe|paytm|online|qr|scan)\b/i.test(cleanedLower);

  if (hasKhataKeyword) {
    paymentMode = 'sale_khata';
    if (!customer) {
      confidenceFlags.push({
        field: 'customer',
        label: 'Khata Customer Ambiguous',
        value: 'Defaulted to Cash (no matching Khata name)',
        reason: 'Mentioned Khata/udhaar without a recognized customer name',
        severity: 'amber',
        confidence: 0.58,
      });
      paymentMode = 'sale_cash';
    }
  } else if (hasUpiKeyword) {
    paymentMode = 'sale_upi';
  } else if (customer) {
    // Customer mentioned without "cash" or "upi" -> infer Khata with amber flag
    if (!/\b(cash|nagad|rokda)\b/i.test(cleanedLower)) {
      paymentMode = 'sale_khata';
      confidenceFlags.push({
        field: 'payment_mode',
        label: 'Inferred Khata Credit',
        value: `${customer.name} (Khata)`,
        reason: 'Customer name spoken without "cash/UPI" — booked to Khata ledger',
        severity: 'amber',
        confidence: 0.78,
      });
    }
  }

  // 6. Split multi-item Hinglish utterance on "aur", "and", ",", "+", "&", "saath mein"
  // Note: Do not split on the word "plus" because Indian brands like "Clinic Plus" contain it.
  const segments = cleaned
    .split(/\b(?:aur|and|saath\s+mein)\b|[,+&]/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);

  const items: ParsedSaleItem[] = [];
  const globalNewestOverride = NEWEST_OVERRIDE_REGEX.test(cleaned);

  for (const seg of segments) {
    const matched = matchBestSkuInSegment(seg, skus);
    if (!matched) continue;

    const { qty, unit, inferredQty } = extractQtyAndUnit(seg);
    const segmentNewest = NEWEST_OVERRIDE_REGEX.test(seg);
    const preferNewestBatch =
      segmentNewest ||
      (globalNewestOverride &&
        (matched.sku.category === 'Dairy' || matched.sku.category === 'Bakery'));

    if (inferredQty) {
      confidenceFlags.push({
        field: `qty_${matched.sku.sku_code}`,
        label: `Inferred Quantity (${matched.sku.name})`,
        value: `1 ${unit ?? matched.sku.base_unit}`,
        reason: 'No number spoken before item — defaulted to 1',
        severity: 'amber',
        confidence: 0.72,
      });
    }

    if (preferNewestBatch) {
      confidenceFlags.push({
        field: `batch_${matched.sku.sku_code}`,
        label: 'FEFO Override → Newest Batch',
        value: `Fresh batch selected for ${matched.sku.name}`,
        reason: 'Spoken override ("aaj wala / fresh") bypassed tomorrow-expiring FEFO batch',
        severity: 'amber',
        confidence: 0.92,
      });
    }

    if (unit && ['paav', 'darjan', 'patta', 'peti', 'aadha kilo'].includes(unit)) {
      confidenceFlags.push({
        field: `unit_${matched.sku.sku_code}`,
        label: `Unit Converted (${unit})`,
        value: `${qty} ${unit} → ${matched.sku.base_unit}`,
        reason: 'Normalized pack/weight unit to base inventory unit',
        severity: 'info',
        confidence: 0.94,
      });
    }

    // Merge duplicate SKU in same utterance if needed, otherwise push
    items.push({
      sku: matched.sku,
      rawQty: qty,
      rawUnit: unit,
      preferNewestBatch,
      confidence: inferredQty ? 0.72 : 0.93,
      segmentText: seg,
    });
  }

  if (items.length > 0) {
    return {
      intent: 'sale',
      cleanedTranscript: cleaned,
      selfCorrectionApplied: correctionNote,
      items,
      paymentMode,
      customer,
      confidenceFlags,
    };
  }

  return {
    intent: 'unknown',
    cleanedTranscript: cleaned,
    selfCorrectionApplied: correctionNote,
    items: [],
    paymentMode,
    customer,
    confidenceFlags,
  };
}
