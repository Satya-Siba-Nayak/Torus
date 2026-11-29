import type { OcrBillLineItem, OcrBillParseResult, SkuRecord } from '@torus/shared';
import { addDaysIso, CATEGORY_SHELF_LIFE_DEFAULTS, roundMoney } from '@torus/shared';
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
  apiKeyOrKeys: string | string[]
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
      form.append('language_code', 'hi-IN');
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
  apiKeyOrKeys: string | string[]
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
    target_language_code: 'hi-IN',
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

/**
 * Sarvam Extract OCR adapter for wholesale supplier bill photos with rotated key failover.
 */
export async function extractBillWithSarvamExtract(
  imageBase64: string,
  mimeType: string,
  skus: SkuRecord[],
  apiKeyOrKeys: string | string[]
): Promise<OcrBillParseResult | null> {
  const rotated = getRotatedKeyOrder(parseKeyPool(apiKeyOrKeys));
  if (rotated.length === 0) return null;

  const bytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));

  for (const { key } of rotated) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const blob = new Blob([bytes], { type: mimeType || 'image/jpeg' });
      const form = new FormData();
      form.append('file', blob, 'supplier-bill.jpg');
      form.append('output_format', 'json');

      const res = await fetch('https://api.sarvam.ai/parse/parsepdf', {
        method: 'POST',
        headers: {
          'api-subscription-key': key,
        },
        signal: controller.signal,
        body: form,
      });

      if (!res.ok) {
        if (isRetryableHttpStatus(res.status)) {
          continue;
        }
        return null;
      }

      const rawText = await res.text();
      const lines = rawText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 3);

      const parsedItems: OcrBillLineItem[] = [];
      for (const line of lines) {
        const lower = line.toLowerCase();
        const matched = skus.find(
          (s) =>
            lower.includes(s.name.toLowerCase().split(' ')[0]) ||
            s.hinglish_aliases.some((a) => a.length >= 4 && lower.includes(a.toLowerCase()))
        );
        if (!matched) continue;
        const qtyMatch = line.match(/\b(\d+(?:\.\d+)?)\s*(pcs|pack|pouch|kg|bag|loaf|crate|peti|box)?\b/i);
        const qty = qtyMatch ? Number(qtyMatch[1]) : matched.reorder_qty;
        const shelfDays =
          matched.default_shelf_life_days || CATEGORY_SHELF_LIFE_DEFAULTS[matched.category] || 180;
        parsedItems.push({
          temp_id: `ocr_${matched.id}_${parsedItems.length}`,
          raw_text: line,
          matched_sku_id: matched.id,
          matched_sku_name: matched.name,
          qty,
          unit: matched.base_unit,
          converted_base_qty: qty,
          base_unit: matched.base_unit,
          unit_cost: matched.cost_price,
          line_total: roundMoney(qty * matched.cost_price),
          expiry_date: addDaysIso(shelfDays),
          expiry_source: 'default_shelf_life',
          amber_flags: [
            `Expiry date not printed on bill — auto-set +${shelfDays}d shelf-life rule`,
          ],
          confidence: 0.84,
        });
      }

      if (parsedItems.length === 0) return null;

      return {
        bill_id: `sarvam_${Date.now()}`,
        supplier_id: parsedItems[0]
          ? skus.find((s) => s.id === parsedItems[0].matched_sku_id)?.supplier_id ?? 1
          : 1,
        supplier_name: 'Sarvam Extract Parsed Supplier',
        invoice_no: `INV-${Math.floor(10000 + Math.random() * 89999)}`,
        invoice_date: new Date().toISOString().slice(0, 10),
        source_mode: 'sarvam_extract',
        raw_text: rawText.trim(),
        document_type: 'supplier_bill',
        ocr_engine: 'Sarvam Extract',
        assistant_suggestion: `Commit ${parsedItems.length} parsed bill items to stock`,
        items: parsedItems,
        total_amount: roundMoney(parsedItems.reduce((s, i) => s + i.line_total, 0)),
      };
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}
