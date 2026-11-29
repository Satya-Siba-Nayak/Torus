'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Edit3,
  FileText,
  Loader2,
  PackagePlus,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { OcrBillLineItem, OcrBillParseResult } from '@torus/shared';
import {
  BillItemInlineMatchControls,
  OcrProviderBadge,
} from '@/components/BillItemMatchCard';
import { useShop } from '@/components/ShopProvider';
import {
  commitBillBatches,
  runBillOcr,
  updateInventoryBatch,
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

type ExtendedOcrResult = OcrBillParseResult & {
  raw_text?: string;
  document_type?: string;
  assistant_suggestion?: string;
  ocr_engine?: string;
};

type ExtendedOcrItem = OcrBillLineItem & {
  new_product_name?: string;
  selling_price?: number;
  category?: string;
};

export function UniversalScannerModal() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const {
    dashboard,
    scannerOpen,
    scannerDefaultAction,
    closeScanner,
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
  const [sendingToAi, setSendingToAi] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ExtendedOcrResult | null>(null);
  const [items, setItems] = useState<ExtendedOcrItem[]>([]);
  const [assistantPrompt, setAssistantPrompt] = useState('');
  const [showRawText, setShowRawText] = useState(false);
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

  useEffect(() => {
    if (!scannerOpen) {
      setParsing(false);
      setCommitting(false);
      setSendingToAi(false);
      setParsed(null);
      setItems([]);
      setPreviewImg(null);
      setAssistantPrompt('');
      setShowRawText(false);
      setHighlightMissingCategory(false);
    }
  }, [scannerOpen]);

  if (!scannerOpen) return null;

  const applyParsed = (result: ExtendedOcrResult) => {
    setParsed(result);
    setItems((result.items ?? []) as ExtendedOcrItem[]);
    const defaultPrompt =
      result.assistant_suggestion ||
      (result.items?.length
        ? `Review these scanned items (${result.items.map((i) => `${i.qty} ${i.unit} ${i.matched_sku_name}`).join(', ')}) and tell me what action to take`
        : 'Read this scanned document and help me process it');
    setAssistantPrompt(defaultPrompt);
  };

  const processFile = (file: File) => {
    setParsing(true);
    setParsed(null);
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
        applyParsed(res.parsed as ExtendedOcrResult);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not read the bill. Please try again.');
      } finally {
        setParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) processFile(file);
  };

  const handleSample = async (sb: SampleBillMeta) => {
    setParsing(true);
    setPreviewImg(sb.image_url);
    try {
      const res = await runBillOcr({ sampleId: sb.id });
      applyParsed(res.parsed as ExtendedOcrResult);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Sample bill did not work');
    } finally {
      setParsing(false);
    }
  };

  const updateItem = (idx: number, patch: Partial<ExtendedOcrItem>) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, ...patch };
        next.line_total = Math.round(Number(next.qty || 0) * Number(next.unit_cost || 0) * 100) / 100;
        return next;
      })
    );
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCommitToInventory = async () => {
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
        .map((i) => {
          const isNew = !i.matched_sku_id;
          return {
            sku_id: i.matched_sku_id ?? 0,
            create_if_missing: isNew,
            sku_name: i.new_product_name || i.matched_sku_name || i.raw_text,
            category: (i.category || '').trim() || undefined,
            base_unit: i.base_unit || i.unit || 'pack',
            selling_price: i.selling_price || Math.round(Number(i.unit_cost || 10) * 1.15),
            qty: Number(i.qty),
            unit_cost: Number(i.unit_cost || 0),
            expiry_date: i.expiry_date || undefined,
            notes: `Camera OCR (${i.expiry_source || 'auto'})`,
          };
        });

      const res = await commitBillBatches({
        supplier_id: parsed.supplier_id || 1,
        invoice_no: parsed.invoice_no || `SCAN-${Date.now().toString().slice(-5)}`,
        items: payloadItems,
      });

      const committedBatches: CommittedBatchInfo[] =
        res.data?.batches || res.data?.inserted_batches || [];

      await refreshDashboard({ broadcast: true });
      closeScanner();
      setAddedStockPopup({
        title: `Added ${committedBatches.length || payloadItems.length} Batch(es) to Inventory`,
        subtitle: `${parsed.supplier_name || 'Camera Scan'} · ${parsed.invoice_no || 'OCR Receipt'}`,
        items:
          committedBatches.length > 0
            ? committedBatches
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
      showToast(err instanceof Error ? err.message : 'Failed to add scanned items');
    } finally {
      setCommitting(false);
    }
  };

  const handleSendToAssistant = async () => {
    if (!parsed) return;
    setSendingToAi(true);
    try {
      const itemSummary = items
        .map(
          (i) =>
            `${i.qty} ${i.unit} ${i.new_product_name || i.matched_sku_name} @ ₹${i.unit_cost}${
              i.expiry_date ? ` (exp ${i.expiry_date})` : ''
            }`
        )
        .join('; ');
      const contextPieces = [
        assistantPrompt.trim() || 'Process this scanned document',
        itemSummary ? `Scanned items: ${itemSummary}.` : '',
        parsed.raw_text ? `OCR text: ${parsed.raw_text.slice(0, 500)}` : '',
      ].filter(Boolean);

      closeScanner();
      if (pathname.replace(/\/+$/, '') !== '/assistant') {
        router.push('/assistant');
      }
      await sendChatCommand(contextPieces.join(' '));
    } finally {
      setSendingToAi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 sm:p-4 backdrop-blur-xs"
      onClick={closeScanner}
    >
      <div
        className="torus-card w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t.modalTitle}
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                {t.modalSubtitle}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <div
              className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
              role="group"
              aria-label="Language"
            >
              {MCP_UI_LANG_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setLang(opt.code);
                    saveMcpUiLang(opt.code);
                  }}
                  title={opt.nativeLabel}
                  aria-pressed={lang === opt.code}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                    lang === opt.code
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-contrast)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={closeScanner}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Hidden Inputs */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={uploadRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Primary Capture Buttons — huge & thumb-friendly on phones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={parsing}
              onClick={() => cameraRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-600 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-50"
            >
              <Camera className="h-5 w-5" />
              Take Photo (Camera)
            </button>
            <button
              type="button"
              disabled={parsing}
              onClick={() => uploadRef.current?.click()}
              className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-3.5 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              Upload Image / Receipt
            </button>
          </div>

          {/* Quick Sample Bills (helpful on desktop testing) */}
          {!parsed && !parsing && sampleBills.length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Or Test Instantly with Sample Wholesale Bills
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {sampleBills.map((sb) => (
                  <button
                    key={sb.id}
                    type="button"
                    onClick={() => void handleSample(sb)}
                    className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 text-left hover:border-[var(--border-strong)] cursor-pointer"
                  >
                    <img
                      src={sb.image_url}
                      alt={sb.title}
                      className="h-12 w-10 rounded object-cover border border-[var(--border-hairline)] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {sb.title}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {sb.invoice_no}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Scanning Spinner */}
          {parsing && (
            <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] py-10 px-4 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
              <div className="text-xs font-medium text-[var(--text-primary)]">
                {t.scanningTitle}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {t.scanningSubtitle}
              </div>
            </div>
          )}

          {/* Extracted Results */}
          {parsed && !parsing && (
            <div className="space-y-4">
              {/* Preview & Engine Meta */}
              <div className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3">
                {previewImg && (
                  <img
                    src={previewImg}
                    alt="Scanned document"
                    className="h-16 w-16 rounded-lg object-cover border border-[var(--border-hairline)] shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      {parsed.supplier_name || 'Scanned Document'}
                    </span>
                    <OcrProviderBadge parsed={parsed} labels={t} />
                    {parsed.document_type && (
                      <span className="rounded-full border border-[var(--border-hairline)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        {parsed.document_type.replace('_', ' ')}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[var(--text-muted)]">
                    {parsed.invoice_no} · {items.length} item(s) detected
                  </div>
                  {parsed.raw_text && (
                    <button
                      type="button"
                      onClick={() => setShowRawText((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <FileText className="h-3 w-3" />
                      {showRawText ? 'Hide extracted text' : 'View raw extracted text'}
                    </button>
                  )}
                </div>
              </div>

              {showRawText && parsed.raw_text && (
                <pre className="whitespace-pre-wrap rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3 font-mono text-[11px] text-[var(--text-secondary)] max-h-36 overflow-y-auto">
                  {parsed.raw_text}
                </pre>
              )}

              {/* Detected Items (Editable before committing!) */}
              {items.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Extracted Items &amp; Expiry Dates
                    </span>
                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                      Total ₹
                      {items.reduce((s, i) => s + Number(i.line_total || 0), 0).toLocaleString('en-IN')}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {items.map((item, idx) => (
                      <div
                        key={item.temp_id || idx}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={item.matched_sku_id ?? ''}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (!raw) {
                                updateItem(idx, {
                                  matched_sku_id: null,
                                  new_product_name: item.new_product_name || item.matched_sku_name || item.raw_text,
                                  category: '',
                                });
                                return;
                              }
                              const nextId = Number(raw);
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
                            className="flex-1 min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                          >
                            <option value="">
                              + Create New: {item.new_product_name || item.matched_sku_name}
                            </option>
                            {skus.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.base_unit})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="rounded-md p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                            aria-label="Remove item"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                              Qty ({item.unit || 'pcs'})
                            </label>
                            <input
                              type="number"
                              min="0.1"
                              step="any"
                              value={item.qty}
                              onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                              Cost (₹)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.unit_cost}
                              onChange={(e) =>
                                updateItem(idx, { unit_cost: Number(e.target.value) })
                              }
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </div>
                          <div>
                            <label className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mb-0.5">
                              <span>Expiry</span>
                              <span
                                className={`font-mono text-[9px] ${
                                  item.expiry_source === 'printed'
                                    ? 'text-emerald-500'
                                    : 'text-amber-500'
                                }`}
                              >
                                {item.expiry_source === 'printed' ? 'Printed' : 'Auto'}
                              </span>
                            </label>
                            <input
                              type="date"
                              value={item.expiry_date || ''}
                              onChange={(e) =>
                                updateItem(idx, {
                                  expiry_date: e.target.value,
                                  expiry_source: 'printed',
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                            />
                          </div>
                        </div>

                        <BillItemInlineMatchControls
                          item={item}
                          skus={skus}
                          labels={t}
                          highlightMissingCategory={highlightMissingCategory}
                          onChange={(patch) => updateItem(idx, patch)}
                        />

                        {item.amber_flags?.length > 0 && (
                          <div className="flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>{item.amber_flags[0]}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* All-Purpose "Send to Torus Assistant" Box */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                  Send Extracted Info to Torus Assistant (Any Task)
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={assistantPrompt}
                    onChange={(e) => setAssistantPrompt(e.target.value)}
                    placeholder="e.g. Bill these items to Sharma ji, or create customer from this card..."
                    className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                  />
                  <button
                    type="button"
                    disabled={sendingToAi}
                    onClick={() => void handleSendToAssistant()}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50 ${
                      scannerDefaultAction === 'assistant' || items.length === 0
                        ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                        : 'torus-btn-primary'
                    }`}
                  >
                    {sendingToAi ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Send to AI
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {parsed && !parsing && items.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] shrink-0">
            <button
              type="button"
              onClick={() => {
                setParsed(null);
                setItems([]);
                setPreviewImg(null);
              }}
              className="rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Scan Another
            </button>
            <button
              type="button"
              disabled={committing}
              onClick={() => void handleCommitToInventory()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {committing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <PackagePlus className="h-4 w-4" />
              )}
              Add {items.length} Item(s) to Inventory
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Post-Add Confirmation Pop-up with inline Edit (Qty, Cost, Expiry Date)
 * Shown right after OCR commit or New Stock addition.
 */
export function AddedStockConfirmModal() {
  const { addedStockPopup, setAddedStockPopup, refreshDashboard, showToast } = useShop();
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [draftQty, setDraftQty] = useState('');
  const [draftCost, setDraftCost] = useState('');
  const [draftExpiry, setDraftExpiry] = useState('');
  const [saving, setSaving] = useState(false);

  if (!addedStockPopup) return null;

  const startEdit = (idx: number, item: CommittedBatchInfo) => {
    setEditingIdx(idx);
    setDraftQty(String(item.qty_remaining));
    setDraftCost(String(item.cost_price));
    setDraftExpiry((item.expiry_date || '').slice(0, 10));
  };

  const saveEdit = async (idx: number, item: CommittedBatchInfo) => {
    setSaving(true);
    try {
      const nextQty = Number(draftQty);
      const nextCost = Number(draftCost);
      if (item.id > 0) {
        await updateInventoryBatch(item.id, {
          qty_remaining: Number.isFinite(nextQty) && nextQty >= 0 ? nextQty : item.qty_remaining,
          cost_price: Number.isFinite(nextCost) && nextCost >= 0 ? nextCost : item.cost_price,
          expiry_date: draftExpiry || item.expiry_date,
        });
      }
      setAddedStockPopup((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          items: prev.items.map((it, i) =>
            i === idx
              ? {
                  ...it,
                  qty_remaining: Number.isFinite(nextQty) ? nextQty : it.qty_remaining,
                  cost_price: Number.isFinite(nextCost) ? nextCost : it.cost_price,
                  expiry_date: draftExpiry || it.expiry_date,
                }
              : it
          ),
        };
      });
      setEditingIdx(null);
      showToast(`Updated ${item.sku_name}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update batch');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      onClick={() => setAddedStockPopup(null)}
    >
      <div
        className="torus-card w-full max-w-lg max-h-[86vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-hairline)] bg-emerald-500/[0.07]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {addedStockPopup.title}
              </h2>
              {addedStockPopup.subtitle && (
                <p className="text-[11px] text-[var(--text-muted)]">{addedStockPopup.subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAddedStockPopup(null)}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)] px-5">
          {addedStockPopup.items.map((item, idx) => {
            const isEditing = editingIdx === idx;
            return (
              <div key={`${item.batch_code}_${idx}`} className="py-3.5 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {item.sku_name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                      <span>Qty: {item.qty_remaining}</span>
                      <span>·</span>
                      <span>Cost: ₹{item.cost_price}</span>
                      {item.expiry_date && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                            <Calendar className="h-3 w-3" />
                            Exp {item.expiry_date.slice(0, 10)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(idx, item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>

                {isEditing && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2.5 space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                          Qty
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={draftQty}
                          onChange={(e) => setDraftQty(e.target.value)}
                          className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                          Cost (₹)
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={draftCost}
                          onChange={(e) => setDraftCost(e.target.value)}
                          className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                          Expiry Date
                        </label>
                        <input
                          type="date"
                          value={draftExpiry}
                          onChange={(e) => setDraftExpiry(e.target.value)}
                          className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-1.5 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingIdx(null)}
                        className="rounded-md px-2.5 py-1 text-[11px] text-[var(--text-muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void saveEdit(idx, item)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setAddedStockPopup(null)}
            className="torus-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
