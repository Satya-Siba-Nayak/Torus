'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileImage,
  Loader2,
  Upload,
} from 'lucide-react';
import type { OcrBillLineItem, OcrBillParseResult, SkuRecord } from '@torus/shared';
import { commitBillBatches, runBillOcr, type SampleBillMeta } from '@/lib/api';

interface BillScannerPanelProps {
  sampleBills: SampleBillMeta[];
  skus: SkuRecord[];
  onCommitted: (summary: string) => Promise<void>;
}

export function BillScannerPanel({ sampleBills, skus, onCommitted }: BillScannerPanelProps) {
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<OcrBillParseResult | null>(null);
  const [items, setItems] = useState<OcrBillLineItem[]>([]);
  const [commitMessage, setCommitMessage] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSampleClick = async (sample: SampleBillMeta) => {
    setParsing(true);
    setCommitMessage(null);
    setPreviewImg(sample.image_url);
    try {
      const res = await runBillOcr({ sampleId: sample.id });
      setParsed(res.parsed);
      setItems(res.parsed.items);
    } finally {
      setParsing(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setCommitMessage(null);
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
        setParsed(res.parsed);
        setItems(res.parsed.items);
      } finally {
        setParsing(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateItem = (idx: number, patch: Partial<OcrBillLineItem>) => {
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
        .filter((it) => it.matched_sku_id !== null && it.qty > 0)
        .map((it) => ({
          sku_id: it.matched_sku_id as number,
          qty: Number(it.qty),
          unit_cost: Number(it.unit_cost),
          expiry_date: it.expiry_date,
          notes:
            it.amber_flags.length > 0
              ? `OCR Reviewed (${it.expiry_source}): ${it.amber_flags[0]}`
              : `OCR Ingested (${it.expiry_source})`,
        }));
      const res = await commitBillBatches({
        supplier_id: parsed.supplier_id,
        invoice_no: parsed.invoice_no,
        items: payloadItems,
      });
      setCommitMessage(res.summary);
      await onCommitted(res.summary);
    } finally {
      setCommitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
            <Camera className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Supplier Bill Camera / Upload OCR → Dated Inventory Batches
            </h2>
            <p className="text-xs text-zinc-400">
              Uses Sarvam Extract in Live AI mode or bundled wholesale bills in Zero-Key Demo mode
              with automatic shelf-life rules &amp; amber review flags
            </p>
          </div>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={parsing}
            className="inline-flex items-center gap-2 rounded-xl bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload / Snap Bill Photo
          </button>
        </div>
      </div>

      {/* 2 Bundled Sample Indian Wholesale Bills */}
      <div>
        <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-2.5">
          Bundled Indian Wholesale Bills (1-Click Demo OCR)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {sampleBills.map((sb) => (
            <button
              key={sb.id}
              type="button"
              disabled={parsing}
              onClick={() => void handleSampleClick(sb)}
              className="group flex items-center gap-3.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-left transition hover:border-cyan-500/50 hover:bg-zinc-900/70 cursor-pointer"
            >
              <img
                src={sb.image_url}
                alt={sb.title}
                className="h-20 w-16 shrink-0 rounded-lg border border-zinc-800 object-cover bg-zinc-900"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-100 group-hover:text-cyan-300">
                    {sb.title}
                  </span>
                  <span className="font-mono text-[10px] rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-400">
                    {sb.invoice_no}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{sb.description}</p>
                <span className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-cyan-400">
                  <FileImage className="h-3 w-3" />
                  Tap to run OCR &amp; apply shelf-life rules →
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {parsing && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 py-8 text-xs text-zinc-300">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          Parsing supplier bill line items, matching SKUs, and computing expiry dates...
        </div>
      )}

      {commitMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{commitMessage} — check Live Inventory &amp; Glass Box MCP Trace!</span>
        </div>
      )}

      {/* Parsed OCR Staging Table */}
      {parsed && !parsing && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2">
          {previewImg && (
            <div className="lg:col-span-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="text-[11px] font-mono text-zinc-400 mb-2 flex justify-between">
                <span>{parsed.invoice_no}</span>
                <span className="text-cyan-400">{parsed.source_mode}</span>
              </div>
              <img
                src={previewImg}
                alt="Supplier Bill Preview"
                className="w-full rounded-lg border border-zinc-800 max-h-[380px] object-contain bg-zinc-900"
              />
            </div>
          )}

          <div className={previewImg ? 'lg:col-span-8 space-y-3' : 'lg:col-span-12 space-y-3'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-zinc-100">{parsed.supplier_name}</h3>
                <p className="font-mono text-[11px] text-zinc-500">
                  Invoice {parsed.invoice_no} · {items.length} line items · Total ₹
                  {items.reduce((s, i) => s + i.line_total, 0).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
              >
                {committing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Commit {items.length} Batches via inventory_mcp
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const hasAmber = item.amber_flags.length > 0;
                return (
                  <div
                    key={item.temp_id}
                    className={`rounded-xl border p-3 ${
                      hasAmber
                        ? 'border-amber-500/45 bg-amber-950/15'
                        : 'border-zinc-800 bg-zinc-950/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <select
                            value={item.matched_sku_id ?? ''}
                            onChange={(e) => {
                              const nextId = Number(e.target.value);
                              const found = skus.find((s) => s.id === nextId);
                              updateItem(idx, {
                                matched_sku_id: nextId,
                                matched_sku_name: found?.name ?? item.matched_sku_name,
                                base_unit: found?.base_unit ?? item.base_unit,
                              });
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs font-medium text-zinc-100"
                          >
                            {skus.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                          <span className="font-mono text-[10px] text-zinc-500">
                            {Math.round(item.confidence * 100)}% conf
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-zinc-500 truncate">
                          OCR: {item.raw_text}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                          Qty
                          <input
                            type="number"
                            min={1}
                            step="any"
                            value={item.qty}
                            onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                            className="w-16 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
                          />
                          <span className="text-[10px] text-zinc-500">{item.base_unit}</span>
                        </label>

                        <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                          Cost ₹
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={item.unit_cost}
                            onChange={(e) => updateItem(idx, { unit_cost: Number(e.target.value) })}
                            className="w-20 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-100"
                          />
                        </label>

                        <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                          Exp
                          <input
                            type="date"
                            value={item.expiry_date}
                            onChange={(e) => updateItem(idx, { expiry_date: e.target.value })}
                            className={`rounded-md border px-2 py-1 font-mono text-xs ${
                              item.expiry_source === 'default_shelf_life'
                                ? 'border-amber-500/60 bg-amber-950/30 text-amber-200'
                                : 'border-zinc-700 bg-zinc-900 text-zinc-100'
                            }`}
                          />
                        </label>
                      </div>
                    </div>

                    {hasAmber && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {item.amber_flags.map((flag, fi) => (
                          <span
                            key={fi}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] text-amber-200"
                          >
                            <AlertTriangle className="h-3 w-3 text-amber-400" />
                            {flag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
