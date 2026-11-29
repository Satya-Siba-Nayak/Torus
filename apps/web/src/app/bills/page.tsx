'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  FileText,
  Loader2,
  PackagePlus,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { OcrBillLineItem, OcrBillParseResult } from '@torus/shared';
import { PageSkeleton } from '@/components/PageSkeleton';
import { useShop } from '@/components/ShopProvider';
import {
  commitBillBatches,
  runBillOcr,
  type CommittedBatchInfo,
  type SampleBillMeta,
} from '@/lib/api';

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

  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [sendingAi, setSendingAi] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ExtendedOcrResult | null>(null);
  const [items, setItems] = useState<ExtendedOcrItem[]>([]);
  const [assistantTask, setAssistantTask] = useState('');
  const [committedBanner, setCommittedBanner] = useState<string | null>(null);

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const applyParsed = (res: ExtendedOcrResult) => {
    setParsed(res);
    setItems((res.items ?? []) as ExtendedOcrItem[]);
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
    setPreviewImg(sb.image_url);
    try {
      const res = await runBillOcr({ sampleId: sb.id });
      applyParsed(res.parsed as ExtendedOcrResult);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'OCR failed');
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
        showToast(err instanceof Error ? err.message : 'OCR scan failed');
      } finally {
        setParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateItem = (idx: number, patch: Partial<ExtendedOcrItem>) => {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        next.line_total = Math.round(next.qty * next.unit_cost * 100) / 100;
        return next;
      })
    );
  };

  const handleCommit = async () => {
    if (!parsed || items.length === 0) return;
    setCommitting(true);
    try {
      const payloadItems = items
        .filter((i) => Number(i.qty) > 0)
        .map((i) => ({
          sku_id: i.matched_sku_id ?? 0,
          create_if_missing: !i.matched_sku_id,
          sku_name: i.new_product_name || i.matched_sku_name || i.raw_text,
          category: i.category || 'Staples',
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
      showToast(err instanceof Error ? err.message : 'Failed to commit batches');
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
            Universal Camera &amp; Bill Scanner (OCR)
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Snap supplier bills, product labels, expiry dates, or notes — add directly to FEFO
            inventory or send to Torus Assistant
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            Snap Photo (Camera)
          </button>
          <button
            type="button"
            disabled={parsing}
            onClick={() => uploadRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3.5 py-2.5 sm:py-2 text-xs font-semibold  transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Image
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
                  ? 'border-white/[0.2] bg-[var(--bg-elevated)]'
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
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">{sb.title}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0">
                    {sb.invoice_no}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)] line-clamp-2">{sb.description}</p>
                <div className="mt-2 font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                  Run Sample OCR →
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {parsing && (
        <div className="flex items-center justify-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] py-12 text-xs text-[var(--text-primary)]">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-700 dark:text-emerald-400" />
          Reading image with Vision OCR — extracting products, prices &amp; expiry dates...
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
            {previewImg && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-hairline)] font-mono text-[10px] text-[var(--text-secondary)]">
                  <span>{parsed.invoice_no}</span>
                  <span className="text-emerald-700 dark:text-emerald-400">{parsed.ocr_engine || parsed.source_mode}</span>
                </div>
                <img
                  src={previewImg}
                  alt="Scanned Document"
                  className="w-full rounded-lg border border-[var(--border-hairline)] max-h-[380px] object-contain bg-[var(--bg-canvas)]"
                />
              </div>
            )}

            {parsed.raw_text && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  <FileText className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  Extracted Text
                </div>
                <pre className="whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-2.5 font-mono text-[10px] leading-relaxed text-[var(--text-secondary)] max-h-48 overflow-y-auto">
                  {parsed.raw_text}
                </pre>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {/* Send to Assistant Bar (All-Purpose OCR!) */}
            <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Send Scanned Info to Torus Assistant (Bill, Create Customer, Check Stock, Anything)
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={assistantTask}
                  onChange={(e) => setAssistantTask(e.target.value)}
                  placeholder="Tell Torus what to do with this scan..."
                  className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-emerald-500/40"
                />
                <button
                  type="button"
                  disabled={sendingAi}
                  onClick={() => void handleSendToAssistant()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg torus-btn-primary px-4 py-2 text-xs font-semibold  cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {sendingAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Send to Assistant
                </button>
              </div>
            </div>

            {/* Inventory Commit Staging */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">{parsed.supplier_name}</h2>
                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {parsed.invoice_no} · {items.length} items · ₹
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
                  Add {items.length} Batch(es) to Inventory
                </button>
              </div>

              <div className="divide-y divide-[var(--border-hairline)]">
                {items.map((item, idx) => (
                  <div key={item.temp_id || idx} className="p-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <select
                          value={item.matched_sku_id ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) {
                              updateItem(idx, { matched_sku_id: null });
                              return;
                            }
                            const nextId = Number(val);
                            const found = skus.find((s) => s.id === nextId);
                            updateItem(idx, {
                              matched_sku_id: nextId,
                              matched_sku_name: found?.name ?? item.matched_sku_name,
                              base_unit: found?.base_unit ?? item.base_unit,
                            });
                          }}
                          className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] max-w-full"
                        >
                          <option value="">
                            + Create New Product: {item.new_product_name || item.matched_sku_name}
                          </option>
                          {skus.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.sku_code})
                            </option>
                          ))}
                        </select>
                        <div className="mt-1 font-mono text-[10px] text-[var(--text-muted)] truncate">
                          OCR: {item.raw_text}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] text-[var(--text-muted)]">Qty</span>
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
