'use client';

import React, { useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, Upload } from 'lucide-react';
import type { OcrBillLineItem, OcrBillParseResult } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { commitBillBatches, runBillOcr, type SampleBillMeta } from '@/lib/api';

export default function BillScannerPage() {
  const { dashboard, refreshDashboard, showToast } = useShop();
  const skus = dashboard?.skus ?? [];
  const sampleBills = dashboard?.sampleBills ?? [];

  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [parsed, setParsed] = useState<OcrBillParseResult | null>(null);
  const [items, setItems] = useState<OcrBillLineItem[]>([]);
  const [committedBanner, setCommittedBanner] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSample = async (sb: SampleBillMeta) => {
    setParsing(true);
    setCommittedBanner(null);
    setPreviewImg(sb.image_url);
    try {
      const res = await runBillOcr({ sampleId: sb.id });
      setParsed(res.parsed);
      setItems(res.parsed.items);
    } finally {
      setParsing(false);
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      const res = await commitBillBatches({
        supplier_id: parsed.supplier_id,
        invoice_no: parsed.invoice_no,
        items: items
          .filter((i) => i.matched_sku_id !== null && i.qty > 0)
          .map((i) => ({
            sku_id: i.matched_sku_id as number,
            qty: Number(i.qty),
            unit_cost: Number(i.unit_cost),
            expiry_date: i.expiry_date,
            notes:
              i.amber_flags.length > 0
                ? `OCR Reviewed (${i.expiry_source}): ${i.amber_flags[0]}`
                : `OCR Ingested (${i.expiry_source})`,
          })),
      });
      setCommittedBanner(res.summary);
      showToast(res.summary);
      await refreshDashboard();
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Supplier Bill Scanner (OCR)
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Extract wholesale invoices into dated FEFO batches with automatic category shelf-life
            rules
          </p>
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={parsing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload / Snap Bill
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
                  ? 'border-white/[0.2] bg-[#17171D]'
                  : 'border-white/[0.07] bg-[#121216] hover:border-white/[0.14]'
              }`}
            >
              <img
                src={sb.image_url}
                alt={sb.title}
                className="h-20 w-16 shrink-0 rounded-md border border-white/[0.08] object-cover bg-[#0B0B0E]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-100 truncate">{sb.title}</span>
                  <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                    {sb.invoice_no}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-400 line-clamp-2">{sb.description}</p>
                <div className="mt-2 font-mono text-[10px] text-zinc-400">
                  Run Demo OCR →
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {parsing && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-[#121216] py-10 text-xs text-zinc-400">
          <Loader2 className="h-4 w-4 animate-spin text-zinc-300" />
          Extracting invoice line items and applying shelf-life rules...
        </div>
      )}

      {committedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] px-4 py-3 text-xs text-emerald-200">
          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{committedBanner}</span>
        </div>
      )}

      {/* Split-Screen Staging Workbench */}
      {parsed && !parsing && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {previewImg && (
            <div className="lg:col-span-4 rounded-xl border border-white/[0.07] bg-[#121216] p-3">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.06] font-mono text-[10px] text-zinc-400">
                <span>{parsed.invoice_no}</span>
                <span>{parsed.source_mode}</span>
              </div>
              <img
                src={previewImg}
                alt="Supplier Bill"
                className="w-full rounded-lg border border-white/[0.06] max-h-[460px] object-contain bg-[#0A0A0C]"
              />
            </div>
          )}

          <div
            className={`${
              previewImg ? 'lg:col-span-8' : 'lg:col-span-12'
            } rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-white/[0.06]">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">{parsed.supplier_name}</h2>
                <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {parsed.invoice_no} · {items.length} items · ₹
                  {items.reduce((s, i) => s + i.line_total, 0).toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                disabled={committing}
                onClick={() => void handleCommit()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors cursor-pointer disabled:opacity-50"
              >
                {committing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                Commit {items.length} Batches
              </button>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {items.map((item, idx) => (
                <div key={item.temp_id} className="p-4 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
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
                        className="rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2.5 py-1.5 text-xs font-medium text-zinc-100 max-w-full"
                      >
                        {skus.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <div className="mt-1 font-mono text-[10px] text-zinc-500 truncate">
                        {item.raw_text} ({Math.round(item.confidence * 100)}%)
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                      <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                        Qty
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={item.qty}
                          onChange={(e) => updateItem(idx, { qty: Number(e.target.value) })}
                          className="w-16 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 font-mono text-xs text-zinc-100"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                        Cost
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={item.unit_cost}
                          onChange={(e) => updateItem(idx, { unit_cost: Number(e.target.value) })}
                          className="w-20 rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 font-mono text-xs text-zinc-100"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px] text-zinc-500">
                        Exp
                        <input
                          type="date"
                          value={item.expiry_date}
                          onChange={(e) => updateItem(idx, { expiry_date: e.target.value })}
                          className={`rounded-md border px-2 py-1 font-mono text-xs ${
                            item.expiry_source === 'default_shelf_life'
                              ? 'border-amber-500/45 bg-amber-500/10 text-amber-200'
                              : 'border-white/[0.08] bg-[#0B0B0E] text-zinc-100'
                          }`}
                        />
                      </label>
                    </div>
                  </div>

                  {item.amber_flags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.amber_flags.map((flag, fi) => (
                        <span
                          key={fi}
                          className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200"
                        >
                          <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />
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
      )}
    </div>
  );
}
