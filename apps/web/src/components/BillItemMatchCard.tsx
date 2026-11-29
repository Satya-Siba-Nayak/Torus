'use client';

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  matchProductAgainstCatalog,
  PRODUCT_CATEGORIES,
  resolveGstForProduct,
  SKU_AUTO_MATCH_THRESHOLD,
  type OcrBillLineItem,
  type OcrBillParseResult,
  type SkuRecord,
} from '@torus/shared';
import type { BillsScannerLabels } from '@/lib/bills-i18n';

export function OcrProviderBadge({
  parsed,
  labels,
}: {
  parsed: OcrBillParseResult;
  labels: BillsScannerLabels;
}) {
  const provider = parsed.ocr_provider_used;
  const fallbackUsed = Boolean(parsed.ocr_fallback_used);

  const label =
    provider === 'sarvam_ocr'
      ? labels.sarvamDefaultLabel
      : provider === 'gemini_vision'
        ? labels.geminiFallbackLabel
        : provider === 'demo_parser'
          ? labels.demoParserLabel
          : parsed.ocr_engine || parsed.source_mode;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
          provider === 'sarvam_ocr'
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
            : provider === 'gemini_vision'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
        }`}
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            provider === 'sarvam_ocr'
              ? 'bg-emerald-500'
              : provider === 'gemini_vision'
                ? 'bg-amber-500'
                : 'bg-zinc-400'
          }`}
        />
        {label}
      </span>
      {fallbackUsed && (
        <span
          title={parsed.ocr_fallback_reason || ''}
          className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300"
        >
          {labels.fallbackBadge}
          {parsed.ocr_fallback_reason ? ` · ${parsed.ocr_fallback_reason}` : ''}
        </span>
      )}
    </div>
  );
}

export function BillItemInlineMatchControls({
  item,
  skus,
  labels,
  highlightMissingCategory,
  onChange,
}: {
  item: OcrBillLineItem;
  skus: SkuRecord[];
  labels: BillsScannerLabels;
  highlightMissingCategory?: boolean;
  onChange: (patch: Partial<OcrBillLineItem>) => void;
}) {
  const isNewProduct = !item.matched_sku_id;
  const candidateName = (item.new_product_name || item.matched_sku_name || item.raw_text || '').trim();

  // Live catalog match check for new/unmatched products
  const liveMatch = useMemo(() => {
    if (!isNewProduct) return null;
    if (item.suggested_sku_id && item.suggested_sku_name) {
      const found = skus.find((s) => s.id === item.suggested_sku_id);
      if (found) {
        return {
          suggestedSku: found,
          suggestedSimilarity: item.suggested_similarity ?? 0.85,
        };
      }
    }
    const computed = matchProductAgainstCatalog(candidateName, skus, SKU_AUTO_MATCH_THRESHOLD);
    const suggestion = computed.autoMatchedSku || computed.suggestedSku;
    if (!suggestion) return null;
    return {
      suggestedSku: suggestion,
      suggestedSimilarity: computed.autoMatchedSku
        ? computed.matchSimilarity
        : computed.suggestedSimilarity,
    };
  }, [isNewProduct, item.suggested_sku_id, item.suggested_sku_name, item.suggested_similarity, candidateName, skus]);

  const selectedCategory = (item.category || '').trim();
  const gstPreview = useMemo(() => {
    if (!selectedCategory) return null;
    return resolveGstForProduct(selectedCategory, candidateName);
  }, [selectedCategory, candidateName]);

  if (!isNewProduct) {
    const matchedSku = skus.find((s) => s.id === item.matched_sku_id);
    if (!matchedSku) return null;
    const simPct = Math.round((item.match_similarity ?? 1) * 100);
    return (
      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          {labels.autoMatchedBadge} ({simPct}%)
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[var(--text-secondary)]">
          {matchedSku.category} · {matchedSku.gst_rate}% {labels.gstAppliedLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.05] dark:bg-amber-500/[0.07] p-3">
      {/* Closest Database Suggestion (when similarity < 98%) */}
      {liveMatch && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/[0.08] px-3 py-2">
          <div className="min-w-0 flex items-start gap-2">
            <Sparkles className="h-3.5 w-3.5 mt-0.5 shrink-0 text-sky-600 dark:text-sky-400" />
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-sky-800 dark:text-sky-300">
                {labels.closestMatchLabel} ({Math.round(liveMatch.suggestedSimilarity * 100)}%)
              </div>
              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {liveMatch.suggestedSku.name}{' '}
                <span className="font-mono text-[10px] font-normal text-[var(--text-muted)]">
                  ({liveMatch.suggestedSku.sku_code} · {liveMatch.suggestedSku.category})
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange({
                matched_sku_id: liveMatch.suggestedSku.id,
                matched_sku_name: liveMatch.suggestedSku.name,
                new_product_name: undefined,
                category: liveMatch.suggestedSku.category,
                base_unit: liveMatch.suggestedSku.base_unit,
                gst_rate: liveMatch.suggestedSku.gst_rate,
                hsn_code: liveMatch.suggestedSku.hsn_code,
                match_similarity: liveMatch.suggestedSimilarity,
                suggested_sku_id: null,
                suggested_sku_name: null,
              })
            }
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 transition-colors cursor-pointer shrink-0"
          >
            <CheckCircle2 className="h-3 w-3" />
            {labels.useSuggestedBtn}
          </button>
        </div>
      )}

      {/* Inline Create New Product + Required Product Category for GST */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          <PlusCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{labels.createNewInlineBadge}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-medium text-[var(--text-muted)] mb-1">
              {labels.newProductNameLabel}
            </label>
            <input
              type="text"
              value={item.new_product_name ?? item.matched_sku_name ?? ''}
              onChange={(e) => {
                const nextName = e.target.value;
                const nextGst = selectedCategory
                  ? resolveGstForProduct(selectedCategory, nextName)
                  : null;
                onChange({
                  new_product_name: nextName,
                  matched_sku_name: nextName,
                  ...(nextGst
                    ? { gst_rate: nextGst.gst_rate, hsn_code: nextGst.hsn_code }
                    : {}),
                });
              }}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="flex items-center gap-1 text-[10px] font-semibold text-[var(--text-primary)] mb-1">
              <Tag className="h-3 w-3 text-amber-600 dark:text-amber-400" />
              <span>{labels.categoryPromptLabel}</span>
              <span className="text-rose-600 dark:text-rose-400">*</span>
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => {
                const cat = e.target.value;
                const gst = cat ? resolveGstForProduct(cat, candidateName) : null;
                onChange({
                  category: cat,
                  gst_rate: gst?.gst_rate,
                  hsn_code: gst?.hsn_code,
                });
              }}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] bg-[var(--bg-input)] focus:outline-none ${
                highlightMissingCategory && !selectedCategory
                  ? 'border-rose-500 ring-2 ring-rose-500/25'
                  : !selectedCategory
                    ? 'border-amber-500/60'
                    : 'border-emerald-500/45'
              }`}
            >
              <option value="">{labels.selectCategoryPlaceholder}</option>
              {PRODUCT_CATEGORIES.map((cat) => {
                const rule = resolveGstForProduct(cat, candidateName);
                return (
                  <option key={cat} value={cat}>
                    {cat} ({rule.gst_rate}% GST)
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {gstPreview ? (
          <div className="flex flex-wrap items-center gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono font-semibold text-emerald-700 dark:text-emerald-300">
              {gstPreview.slab_label} · HSN {gstPreview.hsn_code}
            </span>
            <span className="text-[var(--text-muted)]">{gstPreview.note}</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[10px] text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            <span>{labels.categoryRequiredHint}</span>
          </div>
        )}
      </div>
    </div>
  );
}
