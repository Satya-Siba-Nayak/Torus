'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Camera, ChevronDown, ChevronRight, FileScan, Plus, Search, Sliders, X } from 'lucide-react';
import {
  CATEGORY_SHELF_LIFE_DEFAULTS,
  INDIA_GST_CATEGORY_RULES,
  addDaysIso,
  extractInclusiveGst,
  resolveGstForProduct,
} from '@torus/shared';
import { PageSkeleton } from '@/components/PageSkeleton';
import { useShop } from '@/components/ShopProvider';
import { adjustInventoryStock, createProductSku } from '@/lib/api';

type InventoryTab = 'all' | 'expiring' | 'low_stock' | 'expired_idle' | 'receipts' | 'moves';

const DEFAULT_CATEGORIES = Object.keys(INDIA_GST_CATEGORY_RULES);

export default function InventoryPage() {
  const {
    dashboard,
    loading,
    refreshDashboard,
    showToast,
    openScanner,
    setAddedStockPopup,
  } = useShop();
  const skus = dashboard?.skus ?? [];
  const suppliers = dashboard?.suppliers ?? [];
  const transactions = dashboard?.transactions ?? [];
  const stockMoves = dashboard?.stockMoves ?? [];

  const [activeTab, setActiveTab] = useState<InventoryTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [expandedSkuId, setExpandedSkuId] = useState<number | null>(1);

  // Odoo New Product modal (with automatic CBIC GST 2.0 rate lookup)
  const [newProdOpen, setNewProdOpen] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodCat, setProdCat] = useState('Dairy');
  const [prodUnit, setProdUnit] = useState('pack');
  const [prodPrice, setProdPrice] = useState('60');
  const [prodCost, setProdCost] = useState('48');
  const [prodQty, setProdQty] = useState('20');
  const [customGstRate, setCustomGstRate] = useState<string>('');
  const [customHsn, setCustomHsn] = useState<string>('');
  const [savingProd, setSavingProd] = useState(false);

  const autoGstRule = useMemo(
    () => resolveGstForProduct(prodCat, prodName),
    [prodCat, prodName]
  );
  const effectiveGstRate =
    customGstRate.trim() !== '' && Number.isFinite(Number(customGstRate))
      ? Math.max(0, Number(customGstRate))
      : autoGstRule.gst_rate;
  const effectiveHsn = customHsn.trim() || autoGstRule.hsn_code;
  const mrpGstPreview = useMemo(
    () => extractInclusiveGst(Number(prodPrice) || 0, effectiveGstRate),
    [prodPrice, effectiveGstRate]
  );

  // Odoo Stock Adjustment / Scrap modal
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjSkuId, setAdjSkuId] = useState<number>(1);
  const [adjDelta, setAdjDelta] = useState<string>('-1');
  const [adjType, setAdjType] = useState<'adjustment' | 'scrap' | 'receipt'>('adjustment');
  const [adjReason, setAdjReason] = useState('Cycle count adjustment');
  const [savingAdj, setSavingAdj] = useState(false);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    setSavingProd(true);
    try {
      const shelfDays = CATEGORY_SHELF_LIFE_DEFAULTS[prodCat] ?? 180;
      const openQty = Number(prodQty) || 0;
      const unitCostNum = Number(prodCost) || 40;
      const res = await createProductSku({
        name: prodName.trim(),
        category: prodCat,
        base_unit: prodUnit,
        selling_price: Number(prodPrice) || 50,
        cost_price: unitCostNum,
        gst_rate: effectiveGstRate,
        hsn_code: effectiveHsn,
        reorder_point: 5,
        opening_qty: openQty,
        shelf_life_days: shelfDays,
        supplier_id: suppliers[0]?.id ?? 1,
      });
      setNewProdOpen(false);
      setProdName('');
      setCustomGstRate('');
      setCustomHsn('');
      showToast(
        `Added ${res.name} (${res.sku_code}) · ${res.gst_rate}% GST (HSN ${res.hsn_code}) included in MRP.`
      );
      await refreshDashboard({ broadcast: true });
      setAddedStockPopup({
        title: `Added ${res.name} to Inventory`,
        subtitle: `${res.sku_code} · ${res.gst_rate}% GST (HSN ${res.hsn_code})`,
        items: [
          {
            id: 0,
            sku_id: res.sku_id,
            sku_name: res.name,
            batch_code: `${res.sku_code.slice(0, 6)}-OPEN`,
            qty_remaining: openQty,
            cost_price: unitCostNum,
            expiry_date: addDaysIso(shelfDays),
          },
        ],
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create product');
    } finally {
      setSavingProd(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = Number(adjDelta);
    if (!delta) return;
    setSavingAdj(true);
    try {
      const res = await adjustInventoryStock({
        sku_id: adjSkuId,
        qty_delta: delta,
        move_type: adjType,
        reason: adjReason.trim() || 'Inventory adjustment',
      });
      setAdjOpen(false);
      showToast(`${res.reference}: ${res.summary}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust stock');
    } finally {
      setSavingAdj(false);
    }
  };

  const stockReceipts = useMemo(
    () => transactions.filter((t) => t.tx_type === 'bill_ingest'),
    [transactions]
  );

  const categories = useMemo(() => {
    const merged = new Set([...DEFAULT_CATEGORIES, ...skus.map((s) => s.category)]);
    return Array.from(merged).sort();
  }, [skus]);

  const summary = useMemo(() => {
    const costVal = skus.reduce((s, k) => s + k.total_stock * k.cost_price, 0);
    const retailVal = skus.reduce((s, k) => s + k.total_stock * k.selling_price, 0);
    const expiring = skus.filter((s) => s.has_expiring_tomorrow).length;
    const low = skus.filter((s) => s.is_low_stock).length;
    const expiredOrIdle = skus.filter(
      (s) => s.is_dead_stock || s.batches.some((b) => (b.days_to_expiry ?? 99) <= 0)
    ).length;
    return { costVal, retailVal, expiring, low, expiredOrIdle };
  }, [skus]);

  const filtered = useMemo(() => {
    return skus.filter((sku) => {
      if (activeTab === 'expiring' && !sku.has_expiring_tomorrow) return false;
      if (activeTab === 'low_stock' && !sku.is_low_stock) return false;
      if (
        activeTab === 'expired_idle' &&
        !sku.is_dead_stock &&
        !sku.batches.some((b) => (b.days_to_expiry ?? 99) <= 0)
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && sku.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          sku.name.toLowerCase().includes(q) ||
          sku.sku_code.toLowerCase().includes(q) ||
          sku.category.toLowerCase().includes(q) ||
          (sku.supplier_name || '').toLowerCase().includes(q) ||
          sku.hinglish_aliases.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [skus, activeTab, categoryFilter, search]);

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-56" cards={4} rows={8} />;
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Inventory &amp; Batches
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Live batch shelf-life tracking, stock receipts, and reorder thresholds
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => openScanner('inventory')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 shadow-xs cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            Camera OCR Add
          </button>
          <button
            type="button"
            disabled={skus.length === 0}
            onClick={() => {
              setAdjSkuId(skus[0]?.id ?? 1);
              setAdjOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#17171C] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sliders className="h-3.5 w-3.5 text-zinc-400" />
            Adjust / Scrap
          </button>
          <button
            type="button"
            onClick={() => setNewProdOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New Product
          </button>
        </div>
      </div>

      {/* Mobile-First Prominent OCR Scanner Banner */}
      <button
        type="button"
        onClick={() => openScanner('inventory')}
        className="sm:hidden flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/[0.1] px-4 py-3.5 text-left active:scale-[0.99] transition-transform cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-sm">
            <Camera className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Snap Bill or Product Label
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              Auto-extract items, prices &amp; expiry dates into stock
            </div>
          </div>
        </div>
        <FileScan className="h-4 w-4 text-emerald-500 shrink-0" />
      </button>

      {/* Hairline Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-white/[0.07] bg-[#121216] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Total Products</div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {skus.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Stock Value (Cost)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            ₹{Math.round(summary.costVal).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Retail Value (MRP)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            ₹{Math.round(summary.retailVal).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Needs Attention</div>
          <div className="mt-1 font-mono text-sm font-medium tabular-nums flex items-center gap-3">
            <span className="text-amber-300">{summary.expiring} expiring</span>
            <span className="text-rose-400">{summary.low} low</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#121216] p-1">
          {[
            { id: 'all', label: `All (${skus.length})` },
            { id: 'expiring', label: `Expiring Soon (${summary.expiring})` },
            { id: 'low_stock', label: `Low Stock (${summary.low})` },
            { id: 'expired_idle', label: `Expired / Slow (${summary.expiredOrIdle})` },
            { id: 'receipts', label: `Stock Receipts (${stockReceipts.length})` },
            { id: 'moves', label: `Stock Moves (${stockMoves.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as InventoryTab)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white/[0.1] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab !== 'receipts' && activeTab !== 'moves' && (
          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-white/[0.07] bg-[#121216] px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none"
            >
              <option value="all" className="bg-[#121216]">
                All Categories
              </option>
              {categories.map((cat) => (
                <option key={cat} value={cat} className="bg-[#121216]">
                  {cat}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, category, supplier..."
                className="w-full rounded-lg border border-white/[0.07] bg-[#121216] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-white/[0.2] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Stock Moves Tab (Odoo Transfers & Adjustments) */}
      {activeTab === 'moves' ? (
        <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                  <th className="py-3 pl-4 pr-3">Reference</th>
                  <th className="py-3 px-3">Product</th>
                  <th className="py-3 px-3">From → To</th>
                  <th className="py-3 px-3">Reason</th>
                  <th className="py-3 pl-3 pr-4 text-right">Qty Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {stockMoves.map((m) => (
                  <tr key={m.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pl-4 pr-3 font-mono text-zinc-200">
                      {m.reference}
                      <div className="text-[10px] uppercase text-zinc-500">{m.move_type}</div>
                    </td>
                    <td className="py-3 px-3 text-zinc-100 font-medium">{m.sku_name}</td>
                    <td className="py-3 px-3 text-zinc-400">
                      {m.location_from} → {m.location_to}
                    </td>
                    <td className="py-3 px-3 text-zinc-400">{m.reason || '—'}</td>
                    <td
                      className={`py-3 pl-3 pr-4 text-right font-mono font-semibold tabular-nums ${
                        m.qty_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.qty_delta > 0 ? `+${m.qty_delta}` : m.qty_delta}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'receipts' ? (
        <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
          {stockReceipts.length === 0 ? (
            <div className="p-10 text-center text-xs text-zinc-500 space-y-2">
              <p>No supplier stock receipts recorded yet.</p>
              <Link
                href="/bills"
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                Scan a Supplier Bill →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {stockReceipts.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3.5 text-xs"
                >
                  <div>
                    <div className="font-medium text-zinc-100">{r.summary}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                      Receipt #{r.id} · {r.created_at}
                    </div>
                  </div>
                  <div className="font-mono font-semibold text-zinc-100 tabular-nums">
                    ₹{r.total_amount.toLocaleString('en-IN')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Full-Width High-Density Inventory Table */
        <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                  <th className="py-3 pl-4 pr-3">Product</th>
                  <th className="py-3 px-3">Category / Supplier</th>
                  <th className="py-3 px-3">Stock Level</th>
                  <th className="py-3 px-3 text-right">Cost / MRP</th>
                  <th className="py-3 px-3 text-right">Batches</th>
                  <th className="py-3 pl-3 pr-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-xs">
                {filtered.map((sku) => {
                  const isExpanded = expandedSkuId === sku.id;
                  const stockPct = Math.min(
                    100,
                    Math.round((sku.total_stock / Math.max(1, sku.reorder_point * 2)) * 100)
                  );
                  const marginPct = Math.round(
                    ((sku.selling_price - sku.cost_price) / Math.max(1, sku.selling_price)) * 100
                  );

                  return (
                    <React.Fragment key={sku.id}>
                      <tr
                        onClick={() => setExpandedSkuId(isExpanded ? null : sku.id)}
                        className="hover:bg-white/[0.025] transition-colors cursor-pointer"
                      >
                        <td className="py-3 pl-4 pr-3">
                          <div className="flex items-start gap-2">
                            {isExpanded ? (
                              <ChevronDown className="h-3.5 w-3.5 text-zinc-500 mt-0.5 shrink-0" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 text-zinc-500 mt-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="font-medium text-zinc-100">{sku.name}</div>
                              <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                                {sku.sku_code}
                                {sku.units_per_patta ? ` · strip=${sku.units_per_patta}` : ''}
                                {sku.units_per_peti ? ` · case=${sku.units_per_peti}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <span className="text-zinc-300">{sku.category}</span>
                            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                              {sku.gst_rate}% GST
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate max-w-[200px]">
                            HSN {sku.hsn_code} · {sku.supplier_name}
                          </div>
                        </td>

                        <td className="py-3 px-3 min-w-[140px]">
                          <div className="flex items-baseline justify-between font-mono tabular-nums">
                            <span
                              className={`font-semibold ${
                                sku.is_low_stock ? 'text-rose-400' : 'text-zinc-100'
                              }`}
                            >
                              {sku.total_stock} {sku.base_unit}
                            </span>
                            <span className="text-[10px] text-zinc-500">
                              min {sku.reorder_point}
                            </span>
                          </div>
                          <div className="mt-1.5 h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                sku.is_low_stock ? 'bg-rose-400' : 'bg-zinc-400'
                              }`}
                              style={{ width: `${stockPct}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          <div className="text-zinc-100">₹{sku.selling_price}</div>
                          <div className="text-[10px] text-zinc-500">
                            ₹{sku.cost_price} · {marginPct}%
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-300">
                          {sku.batches.length}
                        </td>

                        <td className="py-3 pl-3 pr-4 text-right">
                          {sku.has_expiring_tomorrow ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                              Expiring Soon
                            </span>
                          ) : sku.is_low_stock ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-rose-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                              Low Stock
                            </span>
                          ) : sku.is_dead_stock ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                              Slow / Idle
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400/90">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              In Stock
                            </span>
                          )}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#0D0D10]">
                          <td colSpan={6} className="px-4 py-3 pl-10">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
                              FEFO Batch Queue (Earliest expiry sold first unless overridden)
                            </div>
                            {sku.batches.length === 0 ? (
                              <div className="text-xs text-rose-400">No active stock batches.</div>
                            ) : (
                              <div className="rounded-lg border border-white/[0.06] bg-[#121216] divide-y divide-white/[0.05]">
                                {sku.batches.map((b, idx) => {
                                  const urgent = (b.days_to_expiry ?? 99) <= 1;
                                  return (
                                    <div
                                      key={b.id}
                                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-xs"
                                    >
                                      <div className="flex items-center gap-2.5">
                                        <span className="font-mono text-[10px] text-zinc-500">
                                          #{idx + 1}
                                        </span>
                                        <span className="font-mono font-medium text-zinc-200">
                                          {b.batch_code}
                                        </span>
                                        <span className="font-mono text-[10px] text-zinc-500">
                                          src: {b.source}
                                        </span>
                                        {b.notes && (
                                          <span className="text-[11px] text-zinc-400">
                                            · {b.notes}
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-4 font-mono tabular-nums">
                                        <span className="text-zinc-200">
                                          {b.qty_remaining}/{b.qty_initial} {sku.base_unit}
                                        </span>
                                        <span
                                          className={
                                            urgent ? 'text-amber-300 font-medium' : 'text-zinc-400'
                                          }
                                        >
                                          Exp {b.expiry_date}
                                          {urgent ? ' (Tomorrow)' : ` (+${b.days_to_expiry}d)`}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Product Modal */}
      {newProdOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-[2px] overflow-y-auto">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl border border-white/[0.09] bg-[#121216] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-zinc-100">New Inventory Product</h2>
              <button
                type="button"
                onClick={() => setNewProdOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProduct} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Product Name</label>
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="e.g. Amul Masti Dahi 400g"
                  className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Category</label>
                  <select
                    value={prodCat}
                    onChange={(e) => {
                      setProdCat(e.target.value);
                      setCustomGstRate('');
                      setCustomHsn('');
                    }}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                  >
                    {categories.map((c) => {
                      const rule = INDIA_GST_CATEGORY_RULES[c];
                      return (
                        <option key={c} value={c}>
                          {c} {rule ? `(${rule.gst_rate}% GST)` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Unit</label>
                  <input
                    type="text"
                    value={prodUnit}
                    onChange={(e) => setProdUnit(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">MRP Incl. GST (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Cost (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Opening Qty</label>
                  <input
                    type="number"
                    min={0}
                    value={prodQty}
                    onChange={(e) => setProdQty(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
              </div>

              {/* Automatic CBIC India GST 2.0 Breakdown Preview */}
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-3 space-y-2 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-emerald-400">
                    Auto GST ({autoGstRule.source})
                  </span>
                  <span className="font-mono font-semibold text-zinc-100">
                    {effectiveGstRate}% · HSN {effectiveHsn}
                  </span>
                </div>
                <p className="text-zinc-400 leading-snug">{autoGstRule.note}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-[#0B0B0E] px-2.5 py-1.5 font-mono text-[10px] tabular-nums">
                  <span className="text-zinc-400">
                    Base: <strong className="text-zinc-100">₹{mrpGstPreview.taxableValue.toFixed(2)}</strong>
                  </span>
                  <span className="text-zinc-400">
                    CGST ({effectiveGstRate / 2}%): <strong className="text-zinc-100">₹{mrpGstPreview.cgstAmount.toFixed(2)}</strong>
                  </span>
                  <span className="text-zinc-400">
                    SGST ({effectiveGstRate / 2}%): <strong className="text-zinc-100">₹{mrpGstPreview.sgstAmount.toFixed(2)}</strong>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-zinc-500 mb-0.5">Override GST % (optional)</label>
                    <select
                      value={customGstRate}
                      onChange={(e) => setCustomGstRate(e.target.value)}
                      className="w-full rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-[11px] font-mono text-zinc-100"
                    >
                      <option value="">Auto ({autoGstRule.gst_rate}%)</option>
                      <option value="0">0% (Exempt / Nil)</option>
                      <option value="5">5% (Merit)</option>
                      <option value="12">12% (Legacy)</option>
                      <option value="18">18% (Standard)</option>
                      <option value="40">40% (De-merit)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500 mb-0.5">HSN Code</label>
                    <input
                      type="text"
                      value={customHsn}
                      onChange={(e) => setCustomHsn(e.target.value)}
                      placeholder={autoGstRule.hsn_code}
                      className="w-full rounded-md border border-white/[0.08] bg-[#0B0B0E] px-2 py-1 text-[11px] font-mono text-zinc-100"
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setNewProdOpen(false)}
                  className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProd}
                  className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  {savingProd ? 'Saving...' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Adjustment / Scrap Modal */}
      {adjOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-white/[0.09] bg-[#121216] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-zinc-100">Stock Adjustment / Scrap</h2>
              <button
                type="button"
                onClick={() => setAdjOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAdjustStock} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Product</label>
                <select
                  value={adjSkuId}
                  onChange={(e) => setAdjSkuId(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                >
                  {skus.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.total_stock} {s.base_unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">Type</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as 'adjustment' | 'scrap' | 'receipt')}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                  >
                    <option value="adjustment">Cycle Count Adjustment</option>
                    <option value="scrap">Scrap / Expired Write-off</option>
                    <option value="receipt">Manual Stock Receipt</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-300 mb-1">
                    Qty Delta (+/-)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={adjDelta}
                    onChange={(e) => setAdjDelta(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 font-mono text-xs text-zinc-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">Reason</label>
                <input
                  type="text"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs text-zinc-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setAdjOpen(false)}
                  className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAdj}
                  className="rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer"
                >
                  {savingAdj ? 'Applying...' : 'Apply Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
