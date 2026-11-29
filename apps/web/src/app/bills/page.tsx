'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  FileText,
  Loader2,
  PackagePlus,
  Plus,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  addDaysIso,
  matchProductAgainstCatalog,
  SKU_AUTO_MATCH_THRESHOLD,
  type OcrBillLineItem,
  type OcrBillParseResult,
} from '@torus/shared';
import {
  BillItemInlineMatchControls,
  OcrProviderBadge,
} from '@/components/BillItemMatchCard';
import { PageSkeleton } from '@/components/PageSkeleton';
import { useShop } from '@/components/ShopProvider';
import {
  commitBillBatches,
  runBillOcr,
  type CommittedBatchInfo,
  type SampleBillMeta,
} from '@/lib/api';
import { BILLS_SCANNER_TRANSLATIONS } from '@/lib/bills-i18n';
import {
  loadMcpUiLang,
  MCP_UI_LANG_EVENT,
  MCP_UI_LANG_OPTIONS,
  saveMcpUiLang,
  type McpUiLang,
} from '@/lib/mcp-trace-i18n';

export default function BillScannerPage() {
  const router = useRouter();
  const {
    dashboard,
    loading,
    refreshDashboard,
    sendChatCommand,
    setAddedStockPopup,
    showToast,
  } = useShop();
  const skus = dashboard?.skus ?? [];
  const sampleBills = dashboard?.sampleBills ?? [];

  const [lang, setLang] = useState<McpUiLang>('en');
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [sendingAi, setSendingAi] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<OcrBillParseResult | null>(null);
  const [items, setItems] = useState<OcrBillLineItem[]>([]);
  const [assistantTask, setAssistantTask] = useState('');
  const [committedBanner, setCommittedBanner] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [manualName, setManualName] = useState('');
  const [highlightMissingCategory, setHighlightMissingCategory] = useState(false);

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const t = BILLS_SCANNER_TRANSLATIONS[lang];

  useEffect(() => {
    const syncLang = () => setLang(loadMcpUiLang());
    syncLang();
    window.addEventListener(MCP_UI_LANG_EVENT, syncLang);
    window.addEventListener('storage', syncLang);
    return () => {
      window.removeEventListener(MCP_UI_LANG_EVENT, syncLang);
      window.removeEventListener('storage', syncLang);
    };
  }, []);

  const handleSelectLang = (next: McpUiLang) => {
    setLang(next);
    saveMcpUiLang(next);
  };

  const applyParsed = (res: OcrBillParseResult) => {
    setParsed(res);
    setOcrError(null);
    setHighlightMissingCategory(false);
    setItems(res.items ?? []);
    setAssistantTask(
      res.assistant_suggestion ||
        (res.items?.length
          ? `Process these scanned items (${res.items.map((i) => `${i.qty} ${i.unit} ${i.matched_sku_name}`).join(', ')})`
          : 'Extract details from this scanned document and tell me what to do')
    );
  };

  const handleSample = async (sb: SampleBillMeta) => {
    setParsing(true);
    setCommittedBanner(null);
    setOcrError(null);
    setPreviewImg(sb.image_url);
    try {
      const res = await runBillOcr({ sampleId: sb.id });
      applyParsed(res.parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.ocrFailedError;
      setOcrError(msg);
      showToast(msg);
    } finally {
      setParsing(false);
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParsing(true);
    setCommittedBanner(null);
    setOcrError(null);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = String(reader.result || '');
      setPreviewImg(dataUrl);
      const base64 = dataUrl.split(',')[1] || '';
      try {
        const res = await runBillOcr({
          imageBase64: base64,
          mimeType: file.type || 'image/jpeg',
          filename: file.name,
        });
        applyParsed(res.parsed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : t.ocrFailedError;
        setOcrError(msg);
        showToast(msg);
      } finally {
        setParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddManualLine = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualName.trim();
    if (!clean) return;

    const match = matchProductAgainstCatalog(clean, skus, SKU_AUTO_MATCH_THRESHOLD);
    const matched = match.autoMatchedSku;

    const newLine: OcrBillLineItem = {
      temp_id: `manual_${Date.now()}`,
      raw_text: clean,
      matched_sku_id: matched ? matched.id : null,
      matched_sku_name: matched ? matched.name : clean,
      ...(!matched ? { new_product_name: clean } : {}),
      category: matched ? matched.category : '',
      ...(matched ? { gst_rate: matched.gst_rate, hsn_code: matched.hsn_code } : {}),
      match_similarity: match.matchSimilarity,
      suggested_sku_id: match.suggestedSku?.id ?? null,
      suggested_sku_name: match.suggestedSku?.name ?? null,
      suggested_similarity: match.suggestedSimilarity,
      qty: 1,
      unit: matched?.base_unit || 'pack',
      converted_base_qty: 1,
      base_unit: matched?.base_unit || 'pack',
      unit_cost: matched?.cost_price ?? 0,
      line_total: matched?.cost_price ?? 0,
      expiry_date: addDaysIso(matched?.default_shelf_life_days || 180),
      expiry_source: 'default_shelf_life',
      amber_flags: [],
      confidence: matched ? 0.99 : 0.85,
    };

    if (!parsed) {
      setParsed({
        bill_id: `manual_${Date.now()}`,
        supplier_id: matched?.supplier_id ?? 1,
        supplier_name: 'Manual Supplier Bill Entry',
        invoice_no: `BILL-${Math.floor(1000 + Math.random() * 9000)}`,
        invoice_date: new Date().toISOString().slice(0, 10),
        source_mode: 'zero_key_demo',
        ocr_engine: 'Manual Entry',
        ocr_provider_used: 'demo_parser',
        ocr_fallback_used: false,
        items: [newLine],
        total_amount: newLine.line_total,
      });
      setItems([newLine]);
    } else {
      setItems((prev) => [...prev, newLine]);
    }
    setManualName('');
    setHighlightMissingCategory(false);
  };

  const updateItem = (idx: number, patch: Partial<OcrBillLineItem>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        next.line_total = Math.round(Number(next.qty || 0) * Number(next.unit_cost || 0) * 100) / 100;
        return next;
      })
    );
  };

  const handleCommit = async () => {
    if (!parsed || items.length === 0) return;

    const missingCategory = items.some(
      (i) => Number(i.qty) > 0 && !i.matched_sku_id && !(i.category || '').trim()
    );
    if (missingCategory) {
      setHighlightMissingCategory(true);
      showToast(t.categoryRequiredToast);
      return;
    }

    setCommitting(true);
    try {
      const payloadItems = items
        .filter((i) => Number(i.qty) > 0)
        .map((i) => ({
          sku_id: i.matched_sku_id ?? 0,
          create_if_missing: !i.matched_sku_id,
          sku_name: i.new_product_name || i.matched_sku_name || i.raw_text,
          category: (i.category || '').trim() || undefined,
          base_unit: i.base_unit || i.unit || 'pack',
          selling_price: i.selling_price || Math.round(Number(i.unit_cost || 10) * 1.15),
          qty: Number(i.qty),
          unit_cost: Number(i.unit_cost),
          expiry_date: i.expiry_date || undefined,
          notes:
            i.amber_flags.length > 0
              ? `OCR Reviewed (${i.expiry_source}): ${i.amber_flags[0]}`
              : `OCR Ingested (${i.expiry_source})`,
        }));

      const res = await commitBillBatches({
        supplier_id: parsed.supplier_id || 1,
        invoice_no: parsed.invoice_no || `OCR-${Date.now().toString().slice(-5)}`,
        items: payloadItems,
      });

      const batches: CommittedBatchInfo[] =
        res.data?.batches || res.data?.inserted_batches || [];

      setCommittedBanner(res.summary);
      setHighlightMissingCategory(false);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });

      setAddedStockPopup({
        title: `Committed ${batches.length || payloadItems.length} Batch(es) to Inventory`,
        subtitle: `${parsed.supplier_name} · ${parsed.invoice_no}`,
        items:
          batches.length > 0
            ? batches
            : payloadItems.map((p, idx) => ({
                id: 0,
                sku_id: p.sku_id,
                sku_name: p.sku_name,
                batch_code: `OCR-${idx + 1}`,
                qty_remaining: p.qty,
                cost_price: p.unit_cost,
                expiry_date: p.expiry_date || '',
              })),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t.commitFailedError);
    } finally {
      setCommitting(false);
    }
  };

  const handleSendToAssistant = async () => {
    if (!parsed) return;
    setSendingAi(true);
    try {
      const itemSummary = items
        .map(
          (i) =>
            `${i.qty} ${i.unit} ${i.new_product_name || i.matched_sku_name} @ ₹${i.unit_cost}${
              i.expiry_date ? ` (exp ${i.expiry_date})` : ''
            }`
        )
        .join('; ');
      const prompt = [
        assistantTask.trim() || 'Process this scanned document',
        itemSummary ? `Items: ${itemSummary}.` : '',
        parsed.raw_text ? `Raw OCR text: ${parsed.raw_text.slice(0, 600)}` : '',
      ]
        .filter(Boolean)
        .join(' ');
      router.push('/assistant');
      await sendChatCommand(prompt);
    } finally {
      setSendingAi(false);
    }
  };

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-60" cards={2} rows={5} />;
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            {t.pageTitle}
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{t.pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
            role="group"
            aria-label="Language"
          >
            {MCP_UI_LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => handleSelectLang(opt.code)}
                title={opt.nativeLabel}
                aria-pressed={lang === opt.code}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  lang === opt.code
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-contrast)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleUpload}
            className="hidden"
          />
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing}
            onClick={() => cameraRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
          >
            <Camera className="h-4 w-4" />
            {t.snapPhoto}
          </button>
          <button
            type="button"
            disabled={parsing}
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3.5 py-2.5 sm:py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {t.uploadImage}
          </button>
        </div>
      </div>

      {/* Bundled Sample Invoices */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sampleBills.map((sb) => {
          const active = parsed?.bill_id === sb.id;
          return (
            <button
              key={sb.id}
              type="button"
              disabled={parsing}
              onClick={() => void handleSample(sb)}
              className={`flex items-center gap-4 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
              }`}
            >
              <img
                src={sb.image_url}
                alt={sb.title}
                className="h-20 w-16 shrink-0 rounded-md border border-[var(--border-hairline)] object-cover bg-[var(--bg-input)]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {sb.title}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                    {sb.invoice_no}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)] line-clamp-2">
                  {sb.description}
                </p>
                <div className="mt-2 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                  {t.runSampleOcr}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Manual Product Line Entry (tests ~98% fuzzy matching + inline create + GST category) */}
      <form
        onSubmit={handleAddManualLine}
        className="flex flex-col sm:flex-row gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
      >
        <input
          type="text"
          value={manualName}
          onChange={(e) => setManualName(e.target.value)}
          placeholder={t.manualProductPlaceholder}
          className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-emerald-500/40"
        />
        <button
          type="submit"
          disabled={!manualName.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          {t.addItemBtn}
        </button>
      </form>

      {parsing && (
        <div className="flex items-center justify-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] py-12 px-4 text-center text-xs text-[var(--text-primary)]">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>{t.scanningTitle}</span>
        </div>
      )}

      {ocrError && !parsing && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{ocrError}</span>
        </div>
      )}

      {committedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-200">
          <Check className="h-4 w-4 text-emerald-500 shrink-0" />
          <span>{committedBanner}</span>
        </div>
      )}

      {/* Split-Screen Staging Workbench */}
      {parsed && !parsing && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)] font-mono text-[10px] text-[var(--text-secondary)]">
                <span>{parsed.invoice_no}</span>
                <OcrProviderBadge parsed={parsed} labels={t} />
              </div>
              {previewImg && (
                <img
                  src={previewImg}
                  alt="Scanned Document"
                  className="w-full rounded-lg border border-[var(--border-hairline)] max-h-[380px] object-contain bg-[var(--bg-canvas)]"
                />
              )}
            </div>

            {parsed.raw_text && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  <FileText className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  {t.extractedText}
                </div>
                <pre className="whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)] max-h-48 overflow-y-auto">
                  {parsed.raw_text}
                </pre>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {/* Send to Assistant Bar */}
            <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{t.sendToAssistantTitle}</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={assistantTask}
                  onChange={(e) => setAssistantTask(e.target.value)}
                  placeholder={t.sendToAssistantPlaceholder}
                  className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-emerald-500/40"
                />
                <button
                  type="button"
                  disabled={sendingAi}
                  onClick={() => void handleSendToAssistant()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg torus-btn-primary px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {sendingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {t.sendToAssistantBtn}
                </button>
              </div>
            </div>

            {/* Inventory Commit Staging */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {parsed.supplier_name}
                  </h2>
                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {parsed.invoice_no} · {items.length} {t.itemsDetected} · ₹
                    {items.reduce((s, i) => s + i.line_total, 0).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={committing || items.length === 0}
                  onClick={() => void handleCommit()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {committing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PackagePlus className="h-3.5 w-3.5" />
                  )}
                  {t.addBatchesBtn} ({items.length})
                </button>
              </div>

              <div className="divide-y divide-[var(--border-hairline)]">
                {items.map((item, idx) => (
                  <div key={item.temp_id || idx} className="p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <select
                          value={item.matched_sku_id ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) {
                              updateItem(idx, {
                                matched_sku_id: null,
                                new_product_name: item.new_product_name || item.matched_sku_name || item.raw_text,
                                category: '',
                              });
                              return;
                            }
                            const nextId = Number(val);
                            const found = skus.find((s) => s.id === nextId);
                            updateItem(idx, {
                              matched_sku_id: nextId,
                              matched_sku_name: found?.name ?? item.matched_sku_name,
                              new_product_name: undefined,
                              category: found?.category ?? item.category,
                              base_unit: found?.base_unit ?? item.base_unit,
                              gst_rate: found?.gst_rate,
                              hsn_code: found?.hsn_code,
                              match_similarity: 1,
                            });
                          }}
                          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] max-w-full"
                        >
                          <option value="">
                            {t.createNewOption}: {item.new_product_name || item.matched_sku_name}
                          </option>
                          {skus.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.sku_code})
                            </option>
                          ))}
                        </select>
                        <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)] truncate">
                          Read: {item.raw_text}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-[var(--text-muted)]">{t.qtyLabel}</span>
                          <input
                            type="number"
                            min="0.1"
                            step="any"
                            value={item.qty}
                            onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                            className="w-16 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-[var(--text-muted)]">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.unit_cost}
                            onChange={(e) => updateItem(idx, { unit_cost: Number(e.target.value) })}
                            className="w-20 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                          <input
                            type="date"
                            value={item.expiry_date || ''}
                            onChange={(e) =>
                              updateItem(idx, {
                                expiry_date: e.target.value,
                                expiry_source: 'printed',
                              })
                            }
                            className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Fuzzy match suggestion + inline Create New Product + Required GST Category */}
                    <BillItemInlineMatchControls
                      item={item}
                      skus={skus}
                      labels={t}
                      highlightMissingCategory={highlightMissingCategory}
                      onChange={(patch) => updateItem(idx, patch)}
                    />

                    {item.amber_flags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.amber_flags.map((flag, fIdx) => (
                          <span
                            key={fIdx}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-700 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {flag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
