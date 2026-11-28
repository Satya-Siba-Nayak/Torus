import type { OcrBillLineItem, OcrBillParseResult, SkuRecord } from '@torus/shared';
import { addDaysIso, CATEGORY_SHELF_LIFE_DEFAULTS, roundMoney } from '@torus/shared';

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
 * Sarvam Dictate STT adapter (saaras:v4 with keyterm prompting from SQLite SKUs & customers,
 * with automatic fallback to saaras:v3 if needed).
 */
export async function transcribeWithSarvamDictate(
  audioBase64: string,
  mimeType: string,
  vocabularyTerms: string[],
  apiKey: string
): Promise<SarvamSttResult> {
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

  const attempt = async (model: 'saaras:v4' | 'saaras:v3', includePrompt: boolean) => {
    const blob = new Blob([bytes], { type: cleanMime });
    const form = new FormData();
    form.append('file', blob, `voice-command.${ext}`);
    form.append('model', model);
    form.append('language_code', 'hi-IN');
    form.append('mode', 'translit');
    if (includePrompt && uniqueTerms.length > 0) {
      form.append('prompt', uniqueTerms.join(', '));
    }

    return fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: form,
    });
  };

  let res = await attempt('saaras:v4', true);
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    // Retry on saaras:v3 without keyterm prompt for older subscription tiers
    res = await attempt('saaras:v3', false);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Sarvam STT (${res.status}): ${errText.slice(0, 220)}`);
  }

  const json = (await res.json()) as { transcript?: string; language_code?: string };
  return {
    transcript: (json.transcript || '').trim(),
    languageCode: json.language_code || 'hi-IN',
    provider: 'sarvam_dictate',
    vocabularyInjectedCount: uniqueTerms.length,
  };
}

/**
 * Sarvam Bulbul v4 Flash TTS adapter for spoken Hinglish Morning Galla Briefings.
 */
export async function synthesizeWithBulbulV4Flash(
  text: string,
  apiKey: string
): Promise<SarvamTtsResult> {
  try {
    const payload = {
      inputs: [text.slice(0, 480)],
      target_language_code: 'hi-IN',
      speaker: 'anushka',
      model: 'bulbul:v4-flash',
      pace: 1.05,
      enable_preprocessing: true,
    };

    let res = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-subscription-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    // Graceful model fallback if account only has bulbul:v2 enabled
    if (!res.ok && res.status === 400) {
      res = await fetch('https://api.sarvam.ai/text-to-speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({ ...payload, model: 'bulbul:v2' }),
      });
    }

    if (!res.ok) {
      return {
        audioBase64: null,
        provider: 'browser_web_speech',
        error: `Sarvam TTS HTTP ${res.status}`,
      };
    }

    const json = (await res.json()) as { audios?: string[] };
    const audio = json.audios?.[0] ?? null;
    return {
      audioBase64: audio,
      provider: audio ? 'sarvam_bulbul_v4_flash' : 'browser_web_speech',
    };
  } catch (err) {
    return {
      audioBase64: null,
      provider: 'browser_web_speech',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Sarvam Extract OCR adapter for Indian wholesale supplier bill photos.
 */
export async function extractBillWithSarvamExtract(
  imageBase64: string,
  mimeType: string,
  skus: SkuRecord[],
  apiKey: string
): Promise<OcrBillParseResult | null> {
  try {
    const bytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: mimeType || 'image/jpeg' });
    const form = new FormData();
    form.append('file', blob, 'supplier-bill.jpg');
    form.append('output_format', 'json');

    const res = await fetch('https://api.sarvam.ai/parse/parsepdf', {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
      },
      body: form,
    });

    if (!res.ok) {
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
      items: parsedItems,
      total_amount: roundMoney(parsedItems.reduce((s, i) => s + i.line_total, 0)),
    };
  } catch {
    return null;
  }
}
