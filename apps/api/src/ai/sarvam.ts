import type { OcrBillLineItem, OcrBillParseResult, SkuRecord } from '@torus/shared';
import {
  addDaysIso,
  CATEGORY_SHELF_LIFE_DEFAULTS,
  matchProductAgainstCatalog,
  roundMoney,
  SKU_AUTO_MATCH_THRESHOLD,
} from '@torus/shared';
import {
  formatHttpFailureReason,
  getRotatedKeyOrder,
  isRetryableHttpStatus,
  parseKeyPool,
  sanitizeAttemptReason,
} from './key-pool.js';

export interface SarvamSttResult {
  transcript: string;
  languageCode: string;
  provider: 'sarvam_dictate';
  vocabularyInjectedCount: number;
}

export interface SarvamTtsResult {
  audioBase64: string | null;
  provider: 'sarvam_bulbul_v4_flash' | 'browser_web_speech';
  error?: string;
}

/**
 * Sarvam Dictate STT adapter (saaras:v4 with keyterm prompting from SQLite/D1 SKUs & customers,
 * automatic fallback to saaras:v3, and key-pool failover).
 */
export async function transcribeWithSarvamDictate(
  audioBase64: string,
  mimeType: string,
  vocabularyTerms: string[],
  apiKeyOrKeys: string | string[],
  languageCode: 'en-IN' | 'hi-IN' | 'mr-IN' = 'hi-IN'
): Promise<SarvamSttResult> {
  const rotated = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys));
  if (rotated.length === 0) {
    throw new Error('Sarvam API key not configured');
  }

  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Strip codec suffixes like "audio/webm;codecs=opus" -> "audio/webm"
  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
  const ext = cleanMime.includes('wav')
    ? 'wav'
    : cleanMime.includes('ogg')
      ? 'ogg'
      : cleanMime.includes('mp4') || cleanMime.includes('m4a')
        ? 'm4a'
        : cleanMime.includes('mpeg') || cleanMime.includes('mp3')
          ? 'mp3'
          : 'webm';

  const uniqueTerms = Array.from(
    new Set(vocabularyTerms.map((t) => t.trim()).filter((t) => t.length >= 2 && t.length <= 40))
  ).slice(0, 45);

  const attempt = async (key: string, model: 'saaras:v4' | 'saaras:v3', includePrompt: boolean) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const blob = new Blob([bytes], { type: cleanMime });
      const form = new FormData();
      form.append('file', blob, `voice-command.${ext}`);
      form.append('model', model);
      form.append('language_code', languageCode);
      form.append('mode', 'translit');
      if (includePrompt && uniqueTerms.length > 0) {
        form.append('prompt', uniqueTerms.join(', '));
      }

      return await fetch('https://api.sarvam.ai/speech-to-text', {
        method: 'POST',
        headers: {
          'api-subscription-key': key,
        },
        signal: controller.signal,
        body: form,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let lastError: Error | null = null;

  for (const { key } of rotated) {
    try {
      let res = await attempt(key, 'saaras:v4', true);
      if (!res.ok && (res.status === 400 || res.status === 422)) {
        // Retry on saaras:v3 without keyterm prompt for older subscription tiers
        res = await attempt(key, 'saaras:v3', false);
      }

      if (!res.ok) {
        const safeErr = formatHttpFailureReason(res.status);
        lastError = new Error(`Sarvam STT (${safeErr})`);
        if (isRetryableHttpStatus(res.status)) {
          continue;
        }
        throw lastError;
      }

      const json = (await res.json()) as { transcript?: string; language_code?: string };
      return {
        transcript: (json.transcript || '').trim(),
        languageCode: json.language_code || 'hi-IN',
        provider: 'sarvam_dictate',
        vocabularyInjectedCount: uniqueTerms.length,
      };
    } catch (err) {
      lastError = new Error(sanitizeAttemptReason(err, 12000));
      continue;
    }
  }

  throw lastError ?? new Error('Sarvam STT transcription failed');
}

/**
 * Sarvam Bulbul v4 Flash TTS adapter for spoken store briefings with rotated key failover.
 */
export async function synthesizeWithBulbulV4Flash(
  text: string,
  apiKeyOrKeys: string | string[],
  languageCode: 'en-IN' | 'hi-IN' | 'mr-IN' = 'hi-IN'
): Promise<SarvamTtsResult> {
  const rotated = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys));
  if (rotated.length === 0) {
    return {
      audioBase64: null,
      provider: 'browser_web_speech',
      error: 'Sarvam API key not configured',
    };
  }

  const payload = {
    inputs: [text.slice(0, 480)],
    target_language_code: languageCode,
    speaker: 'anushka',
    model: 'bulbul:v4-flash',
    pace: 1.05,
    enable_preprocessing: true,
  };

  let lastError = 'Sarvam TTS failed';

  for (const { key } of rotated) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      let res = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': key,
        },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });

      // Graceful model fallback if account only has bulbul:v2 enabled
      if (!res.ok && res.status === 400) {
        const retryController = new AbortController();
        const retryTimer = setTimeout(() => retryController.abort(), 10000);
        try {
          res = await fetch('https://api.sarvam.ai/text-to-speech', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'api-subscription-key': key,
            },
            signal: retryController.signal,
            body: JSON.stringify({ ...payload, model: 'bulbul:v2' }),
          });
        } finally {
          clearTimeout(retryTimer);
        }
      }

      if (!res.ok) {
        lastError = `Sarvam TTS ${formatHttpFailureReason(res.status)}`;
        if (isRetryableHttpStatus(res.status)) {
          continue;
        }
        return {
          audioBase64: null,
          provider: 'browser_web_speech',
          error: lastError,
        };
      }

      const json = (await res.json()) as { audios?: string[] };
      const audio = json.audios?.[0] ?? null;
      return {
        audioBase64: audio,
        provider: audio ? 'sarvam_bulbul_v4_flash' : 'browser_web_speech',
      };
    } catch (err) {
      lastError = sanitizeAttemptReason(err, 10000);
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    audioBase64: null,
    provider: 'browser_web_speech',
    error: lastError,
  };
}

function extractTextFromSarvamPayload(payload: unknown): string {
  if (!payload) return '';
  if (typeof payload === 'string') return payload.trim();
  if (typeof payload !== 'object') return '';
  const obj = payload as Record<string, unknown>;
  for (const field of ['markdown', 'md', 'text', 'content', 'extracted_text', 'html']) {
    const v = obj[field];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  if (Array.isArray(obj.pages)) {
    const joined = obj.pages
      .map((p) => extractTextFromSarvamPayload(p))
      .filter(Boolean)
      .join('\n');
    if (joined) return joined;
  }
  if (Array.isArray(obj.results)) {
    const joined = obj.results
      .map((r) => extractTextFromSarvamPayload(r))
      .filter(Boolean)
      .join('\n');
    if (joined) return joined;
  }
  if (obj.data) {
    return extractTextFromSarvamPayload(obj.data);
  }
  return '';
}

function extractPrintedExpiryIso(line: string): string | null {
  const isoMatch = line.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  const dmyMatch = line.match(
    /(?:exp(?:iry)?|bb|best\s*before|use\s*by)?[:\s-]*\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b/i
  );
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const mo = Number(dmyMatch[2]);
    let y = Number(dmyMatch[3]);
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const myMatch = line.match(/(?:exp(?:iry)?|bb|best\s*before)[:\s-]*(\d{1,2})[-/.](20\d{2})\b/i);
  if (myMatch) {
    const mo = Number(myMatch[1]);
    const y = Number(myMatch[2]);
    if (mo >= 1 && mo <= 12) {
      const lastDay = new Date(Date.UTC(y, mo, 0));
      return lastDay.toISOString().slice(0, 10);
    }
  }
  return null;
}

async function runSarvamDocAiParse(
  bytes: Uint8Array,
  mimeType: string,
  key: string
): Promise<{ text: string | null; retryNextKey: boolean }> {
  const cleanMime = (mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
  const ext = cleanMime.includes('png')
    ? 'png'
    : cleanMime.includes('webp')
      ? 'webp'
      : cleanMime.includes('pdf')
        ? 'pdf'
        : 'jpg';
  const blob = new Blob([bytes as unknown as BlobPart], { type: cleanMime });

  // 1. Modern Sarvam Document AI API (/doc-ai/v1/job/parse -> poll status -> fetch results)
  const submitController = new AbortController();
  const submitTimer = setTimeout(() => submitController.abort(), 9000);
  try {
    const form = new FormData();
    form.append('file', blob, `document.${ext}`);
    form.append('language', 'hi-IN');
    form.append('output_format', 'md');

    const submitRes = await fetch('https://api.sarvam.ai/doc-ai/v1/job/parse', {
      method: 'POST',
      headers: { 'api-subscription-key': key },
      signal: submitController.signal,
      body: form,
    });

    if (submitRes.ok) {
      const submitJson = (await submitRes.json().catch(() => ({}))) as {
        job_id?: string;
        status?: string;
        markdown?: string;
        text?: string;
      };
      const immediateText = extractTextFromSarvamPayload(submitJson);
      if (immediateText) {
        return { text: immediateText, retryNextKey: false };
      }

      const jobId = submitJson.job_id;
      if (jobId) {
        const deadline = Date.now() + 9000;
        let terminalStatus = (submitJson.status || '').toLowerCase();

        while (
          Date.now() < deadline &&
          terminalStatus !== 'completed' &&
          terminalStatus !== 'partially_completed' &&
          terminalStatus !== 'failed' &&
          terminalStatus !== 'rejected'
        ) {
          await new Promise((r) => setTimeout(r, 550));
          const stController = new AbortController();
          const stTimer = setTimeout(() => stController.abort(), 3000);
          try {
            const stRes = await fetch(
              `https://api.sarvam.ai/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
              {
                method: 'GET',
                headers: { 'api-subscription-key': key },
                signal: stController.signal,
              }
            );
            if (!stRes.ok) break;
            const stJson = (await stRes.json().catch(() => ({}))) as { status?: string };
            terminalStatus = (stJson.status || '').toLowerCase();
          } finally {
            clearTimeout(stTimer);
          }
        }

        if (terminalStatus === 'completed' || terminalStatus === 'partially_completed') {
          const resController = new AbortController();
          const resTimer = setTimeout(() => resController.abort(), 4000);
          try {
            const outRes = await fetch(
              `https://api.sarvam.ai/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
              {
                method: 'GET',
                headers: { 'api-subscription-key': key },
                signal: resController.signal,
              }
            );
            if (outRes.ok) {
              const contentType = outRes.headers.get('content-type') || '';
              if (contentType.includes('application/json')) {
                const json = await outRes.json().catch(() => null);
                const extracted = extractTextFromSarvamPayload(json);
                if (extracted) return { text: extracted, retryNextKey: false };
              } else {
                const txt = (await outRes.text()).trim();
                if (txt) return { text: txt, retryNextKey: false };
              }
            }
          } finally {
            clearTimeout(resTimer);
          }
        }
      }
    } else if (isRetryableHttpStatus(submitRes.status)) {
      return { text: null, retryNextKey: true };
    } else if (submitRes.status !== 404 && submitRes.status !== 405) {
      return { text: null, retryNextKey: false };
    }
  } catch {
    // Fall through to legacy endpoint attempt or next key
  } finally {
    clearTimeout(submitTimer);
  }

  // 2. Legacy synchronous parse endpoint fallback (/parse/parsepdf) for older subscription tiers
  const legacyController = new AbortController();
  const legacyTimer = setTimeout(() => legacyController.abort(), 8000);
  try {
    const legacyForm = new FormData();
    legacyForm.append('file', blob, `supplier-bill.${ext}`);
    legacyForm.append('output_format', 'json');

    const legacyRes = await fetch('https://api.sarvam.ai/parse/parsepdf', {
      method: 'POST',
      headers: { 'api-subscription-key': key },
      signal: legacyController.signal,
      body: legacyForm,
    });
    if (!legacyRes.ok) {
      return { text: null, retryNextKey: isRetryableHttpStatus(legacyRes.status) };
    }
    const contentType = legacyRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await legacyRes.json().catch(() => null);
      return { text: extractTextFromSarvamPayload(json) || null, retryNextKey: false };
    }
    const raw = (await legacyRes.text()).trim();
    return { text: raw || null, retryNextKey: false };
  } catch {
    return { text: null, retryNextKey: true };
  } finally {
    clearTimeout(legacyTimer);
  }
}

/**
 * Sarvam Vision 2.1 Document AI OCR adapter (22 Indian languages + English, handwritten & tables)
 * with rotated multi-key failover.
 */
export async function extractBillWithSarvamExtract(
  imageBase64: string,
  mimeType: string,
  skus: SkuRecord[],
  apiKeyOrKeys: string | string[]
): Promise<OcrBillParseResult | null> {
  const rotated = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys));
  if (rotated.length === 0) return null;

  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] || '' : imageBase64;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(cleanBase64), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }

  for (const { key } of rotated) {
    const { text: rawText, retryNextKey } = await runSarvamDocAiParse(bytes, mimeType, key);
    if (!rawText) {
      if (retryNextKey) continue;
      return null;
    }

    const lines = rawText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[|*\-\s]+|[|\s]+$/g, '').trim())
      .filter((l) => l.length > 2);

    const globalExpiry = extractPrintedExpiryIso(rawText);
    const parsedItems: OcrBillLineItem[] = [];

    for (const line of lines) {
      // Extract clean product name candidate (left-most table cell or text before qty/price/expiry markers)
      const primaryCell = line.split('|')[0]?.trim() || line;
      const candidateName = primaryCell
        .replace(/(?:exp(?:iry)?|bb|best\s*before|use\s*by)[:\s-]*.*$/i, '')
        .replace(/(?:@|₹|rs\.?|mrp)\s*\d+(?:\.\d+)?.*$/i, '')
        .replace(/[-–—]\s*\d+(?:\.\d+)?\s*(?:pcs|pc|pack|packs|pkt|pouch|pouches|kg|g|l|ltr|bag|bags|loaf|loaves|crate|peti|box|tray)\b.*$/i, '')
        .trim();

      if (candidateName.length < 3 || /^(?:item|product|description|qty|quantity|rate|amount|total|subtotal|gst|cgst|sgst|invoice|date|bill)\b/i.test(candidateName)) {
        continue;
      }

      const matchResult = matchProductAgainstCatalog(
        candidateName,
        skus,
        SKU_AUTO_MATCH_THRESHOLD
      );
      const matched = matchResult.autoMatchedSku;

      const qtyMatch = line.match(
        /\b(\d+(?:\.\d+)?)\s*(pcs|pc|pack|packs|pkt|pouch|pouches|kg|g|l|ltr|bag|bags|loaf|loaves|crate|peti|box|tray)\b/i
      );
      const priceMatch = line.match(/(?:@|₹|rs\.?|mrp)\s*(\d+(?:\.\d+)?)/i);

      // Skip non-item lines unless they matched/suggested a SKU or contain explicit qty/price
      if (!matched && !matchResult.suggestedSku && !qtyMatch && !priceMatch) {
        continue;
      }

      const qty =
        qtyMatch && Number(qtyMatch[1]) > 0
          ? Number(qtyMatch[1])
          : matched?.reorder_qty ?? 1;
      const unitCost =
        priceMatch && Number(priceMatch[1]) > 0
          ? Number(priceMatch[1])
          : matched?.cost_price ?? 0;

      const lineExpiry = extractPrintedExpiryIso(line) || globalExpiry;
      const shelfDays = matched
        ? matched.default_shelf_life_days || CATEGORY_SHELF_LIFE_DEFAULTS[matched.category] || 180
        : 180;
      const unit = matched?.base_unit || qtyMatch?.[2]?.toLowerCase() || 'pack';

      const flags: string[] = [];
      if (!lineExpiry) {
        flags.push(`Expiry date not printed on bill — auto-set +${shelfDays}d shelf-life rule`);
      }
      if (!matched) {
        flags.push(
          matchResult.suggestedSku
            ? `Below 98% catalog match (${Math.round(matchResult.suggestedSimilarity * 100)}%) — review suggestion or select category to create new product`
            : 'New product not in store catalog — select Product Category for accurate GST'
        );
      }

      parsedItems.push({
        temp_id: `sarvam_${matched?.id ?? 'new'}_${parsedItems.length}`,
        raw_text: line,
        matched_sku_id: matched ? matched.id : null,
        matched_sku_name: matched ? matched.name : candidateName,
        ...(!matched ? { new_product_name: candidateName } : {}),
        category: matched ? matched.category : '',
        ...(matched ? { gst_rate: matched.gst_rate, hsn_code: matched.hsn_code } : {}),
        match_similarity: matchResult.matchSimilarity,
        suggested_sku_id: matchResult.suggestedSku?.id ?? null,
        suggested_sku_name: matchResult.suggestedSku?.name ?? null,
        suggested_similarity: matchResult.suggestedSimilarity,
        qty,
        unit,
        converted_base_qty: qty,
        base_unit: unit,
        unit_cost: roundMoney(unitCost),
        line_total: roundMoney(qty * unitCost),
        expiry_date: lineExpiry || addDaysIso(shelfDays),
        expiry_source: lineExpiry ? 'printed' : 'default_shelf_life',
        amber_flags: flags,
        confidence: matched ? 0.94 : 0.8,
      });
    }

    return {
      bill_id: `sarvam_${Date.now()}`,
      supplier_id: parsedItems[0]
        ? skus.find((s) => s.id === parsedItems[0].matched_sku_id)?.supplier_id ?? 1
        : 1,
      supplier_name:
        parsedItems.length > 0 ? 'Sarvam Vision Parsed Bill' : 'Sarvam Vision Document Scan',
      invoice_no: `SRVM-${Math.floor(10000 + Math.random() * 89999)}`,
      invoice_date: new Date().toISOString().slice(0, 10),
      source_mode: 'sarvam_extract',
      raw_text: rawText.trim(),
      document_type: parsedItems.length > 0 ? 'supplier_bill' : 'general_note',
      ocr_engine: 'Sarvam Vision 2.1 OCR',
      assistant_suggestion:
        parsedItems.length > 0
          ? `Add ${parsedItems.length} scanned items (${parsedItems.map((i) => `${i.qty} ${i.unit} ${i.matched_sku_name}`).join(', ')}) to inventory`
          : `Read this scanned document and help me process it`,
      items: parsedItems,
      total_amount: roundMoney(parsedItems.reduce((s, i) => s + i.line_total, 0)),
    };
  }

  return null;
}
