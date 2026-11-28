'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, FileScan, Search } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';

type StatusFilter = 'all' | 'expiring' | 'low_stock' | 'dead_stock';

export default function InventoryPage() {
  const { dashboard } = useShop();
  const skus = dashboard?.skus ?? [];

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [expandedSkuId, setExpandedSkuId] = useState<number | null>(1);

  const categories = useMemo(
    () => Array.from(new Set(skus.map((s) => s.category))).sort(),
    [skus]
  );

  const summary = useMemo(() => {
    const costVal = skus.reduce((s, k) => s + k.total_stock * k.cost_price, 0);
    const retailVal = skus.reduce((s, k) => s + k.total_stock * k.selling_price, 0);
    const expiring = skus.filter((s) => s.has_expiring_tomorrow).length;
    const low = skus.filter((s) => s.is_low_stock).length;
    const dead = skus.filter((s) => s.is_dead_stock).length;
    return { costVal, retailVal, expiring, low, dead };
  }, [skus]);

  const filtered = useMemo(() => {
    return skus.filter((sku) => {
      if (statusFilter === 'expiring' && !sku.has_expiring_tomorrow) return false;
      if (statusFilter === 'low_stock' && !sku.is_low_stock) return false;
      if (statusFilter === 'dead_stock' && !sku.is_dead_stock) return false;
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
  }, [skus, statusFilter, categoryFilter, search]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Inventory &amp; FEFO Batches
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Live multi-batch shelf-life tracking, Indian unit conversions, and reorder thresholds
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/bills"
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors"
          >
            <FileScan className="h-3.5 w-3.5" />
            Receive Stock (OCR)
          </Link>
        </div>
      </div>

      {/* Hairline Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-white/[0.07] bg-[#121216] divide-y lg:divide-y-0 lg:divide-x divide-white/[0.06]">
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Total SKUs</div>
          <div className="mt-1 font-mono text-lg font-semibold text-zinc-100 tabular-nums">
            {skus.length}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-zinc-500">Inventory Value (Cost)</div>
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
          <div className="text-[11px] text-zinc-500">Action Required</div>
          <div className="mt-1 font-mono text-sm font-medium tabular-nums flex items-center gap-3">
            <span className="text-amber-300">{summary.expiring} exp</span>
            <span className="text-rose-400">{summary.low} low</span>
            <span className="text-zinc-400">{summary.dead} dead</span>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.07] bg-[#121216] p-1">
          {[
            { id: 'all', label: `All (${skus.length})` },
            { id: 'expiring', label: `Expiring Tomorrow (${summary.expiring})` },
            { id: 'low_stock', label: `Low Stock (${summary.low})` },
            { id: 'dead_stock', label: `Dead 30d+ (${summary.dead})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as StatusFilter)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white/[0.1] text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-white/[0.07] bg-[#121216] px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <div className="relative flex-1 sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter SKU, supplier, Hinglish..."
              className="w-full rounded-lg border border-white/[0.07] bg-[#121216] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-white/[0.2] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Full-Width High-Density Table */}
      <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-3 pl-4 pr-3">SKU</th>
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
                              {sku.units_per_patta ? ` · 1 patta=${sku.units_per_patta}` : ''}
                              {sku.units_per_peti ? ` · 1 peti=${sku.units_per_peti}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="text-zinc-300">{sku.category}</div>
                        <div className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                          {sku.supplier_name}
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
                            Exp Tomorrow
                          </span>
                        ) : sku.is_low_stock ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-rose-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                            Low Stock
                          </span>
                        ) : sku.is_dead_stock ? (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
                            Dead 30d+
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400/90">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            Healthy
                          </span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#0D0D10]">
                        <td colSpan={6} className="px-4 py-3 pl-10">
                          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 mb-2">
                            FEFO Batch Queue (Deducted top-to-bottom unless &ldquo;aaj wala&rdquo;
                            override spoken)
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
                          <div className="mt-2 text-[11px] text-zinc-500">
                            Voice aliases:{' '}
                            <span className="font-mono text-zinc-400">
                              {sku.hinglish_aliases.join(', ')}
                            </span>
                          </div>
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
    </div>
  );
}
